import {
  LOCALES,
  menuSchema,
  type Locale,
  type Menu,
  type MenuCategoryAdmin,
  type MenuCategoryCreate,
  type MenuCategoryUpdate,
  type MenuItemAdmin,
  type MenuItemCreate,
  type MenuItemListQuery,
  type MenuItemUpdate,
} from '@krokos/shared';

import {
  ForeignKeyError,
  UniqueConstraintError,
  type Clock,
  type MenuRepository,
} from '../domain/types.js';
import type { CacheSource, ResilientCache } from '../lib/cache.js';
import { Errors } from '../lib/errors.js';
import { toMenuCategoryAdmin, toMenuItemAdmin, toPublicMenuCategory } from './presenters.js';

/** Five minutes: short enough that a missed invalidation heals quickly. */
export const MENU_CACHE_TTL_SECONDS = 300;

export const menuCacheKey = (locale: Locale): string => `menu:v1:${locale}`;

export interface MenuServiceDeps {
  readonly menu: MenuRepository;
  readonly cache: ResilientCache;
  readonly clock: Clock;
}

export class MenuService {
  constructor(private readonly deps: MenuServiceDeps) {}

  /** Public menu for one language. Served from Redis when possible, from PostgreSQL otherwise. */
  async getPublicMenu(locale: Locale): Promise<{ menu: Menu; source: CacheSource }> {
    const { value, source } = await this.deps.cache.getOrLoad(
      menuCacheKey(locale),
      MENU_CACHE_TTL_SECONDS,
      menuSchema,
      async () => {
        const categories = await this.deps.menu.listPublishedMenu();
        return {
          locale,
          categories: categories
            .filter((category) => category.items.length > 0)
            .map((category) => toPublicMenuCategory(category, locale)),
        };
      },
    );
    return { menu: value, source };
  }

  /* ----------------------------------------------------------- admin */

  async listCategories(): Promise<MenuCategoryAdmin[]> {
    const categories = await this.deps.menu.listCategories();
    return categories.map(toMenuCategoryAdmin);
  }

  async createCategory(input: MenuCategoryCreate): Promise<MenuCategoryAdmin> {
    const category = await this.guardSlug(() => this.deps.menu.createCategory(input));
    await this.invalidatePublicMenu();
    return toMenuCategoryAdmin({ ...category, itemCount: 0 });
  }

  async updateCategory(id: string, patch: MenuCategoryUpdate): Promise<MenuCategoryAdmin> {
    const updated = await this.guardSlug(() => this.deps.menu.updateCategory(id, patch));
    if (!updated) {
      throw Errors.notFound('Menu category');
    }
    await this.invalidatePublicMenu();
    const withCount = (await this.deps.menu.listCategories()).find((c) => c.id === id);
    return toMenuCategoryAdmin(withCount ?? { ...updated, itemCount: 0 });
  }

  async listItems(query: MenuItemListQuery): Promise<MenuItemAdmin[]> {
    const items = await this.deps.menu.listItems(query);
    return items.map(toMenuItemAdmin);
  }

  async createItem(input: MenuItemCreate): Promise<MenuItemAdmin> {
    const item = await this.guardSlug(() =>
      this.guardCategory(() => this.deps.menu.createItem(input)),
    );
    await this.invalidatePublicMenu();
    return toMenuItemAdmin(item);
  }

  async updateItem(id: string, patch: MenuItemUpdate): Promise<MenuItemAdmin> {
    const item = await this.guardSlug(() =>
      this.guardCategory(() => this.deps.menu.updateItem(id, patch)),
    );
    if (!item) {
      throw Errors.notFound('Menu item');
    }
    await this.invalidatePublicMenu();
    return toMenuItemAdmin(item);
  }

  async setAvailability(id: string, isAvailable: boolean): Promise<MenuItemAdmin> {
    return this.updateItem(id, { isAvailable });
  }

  /** Hides a dish everywhere while keeping it for the orders that reference it. */
  async archiveItem(id: string): Promise<MenuItemAdmin> {
    const item = await this.deps.menu.updateItem(id, {
      archivedAt: this.deps.clock.now(),
      isAvailable: false,
    });
    if (!item) {
      throw Errors.notFound('Menu item');
    }
    await this.invalidatePublicMenu();
    return toMenuItemAdmin(item);
  }

  private async invalidatePublicMenu(): Promise<void> {
    await this.deps.cache.invalidate(LOCALES.map(menuCacheKey));
  }

  private async guardSlug<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof UniqueConstraintError && error.fields.includes('slug')) {
        throw Errors.conflict('This slug is already in use.', { field: 'slug' });
      }
      throw error;
    }
  }

  private async guardCategory<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof ForeignKeyError) {
        throw Errors.badRequest('The menu category does not exist.', { field: 'categoryId' });
      }
      throw error;
    }
  }
}
