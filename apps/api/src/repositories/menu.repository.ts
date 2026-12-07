import type {
  MenuCategory as MenuCategoryRow,
  MenuItem as MenuItemRow,
  Prisma,
  PrismaClient,
} from '@prisma/client';

import type {
  LocalizedText,
  MenuCategoryCreate,
  MenuCategoryUpdate,
  MenuItemCreate,
  MenuItemUpdate,
  Nutrition,
  Portion,
} from '@krokos/shared';

import type {
  MenuCategoryRecord,
  MenuCategoryWithItems,
  MenuItemRecord,
  MenuRepository,
  OrderableMenuItem,
} from '../domain/types.js';
import { nullIfMissing, translatePrismaErrors } from './prisma-errors.js';

/* ---------------------------------------------------------------- mapping */

export function toMenuCategoryRecord(row: MenuCategoryRow): MenuCategoryRecord {
  const { descriptionTr, descriptionEn, descriptionEl } = row;
  return {
    id: row.id,
    slug: row.slug,
    name: { tr: row.nameTr, en: row.nameEn, el: row.nameEl },
    description:
      descriptionTr !== null && descriptionEn !== null && descriptionEl !== null
        ? { tr: descriptionTr, en: descriptionEn, el: descriptionEl }
        : null,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function toMenuItemRecord(row: MenuItemRow): MenuItemRecord {
  const { portionAmount, portionUnit, kcal, proteinG, carbsG, fatG } = row;
  const { ingredientsTr, ingredientsEn, ingredientsEl } = row;
  return {
    id: row.id,
    categoryId: row.categoryId,
    slug: row.slug,
    name: { tr: row.nameTr, en: row.nameEn, el: row.nameEl },
    description: { tr: row.descriptionTr, en: row.descriptionEn, el: row.descriptionEl },
    priceMinor: row.priceMinor,
    allergens: row.allergens,
    dietaryTags: row.dietaryTags,
    isSignature: row.isSignature,
    isAvailable: row.isAvailable,
    sortOrder: row.sortOrder,
    imageUrl: row.imageUrl,
    portion:
      portionAmount !== null && portionUnit !== null
        ? { amount: portionAmount, unit: portionUnit }
        : null,
    nutrition:
      kcal !== null && proteinG !== null && carbsG !== null && fatG !== null
        ? { kcal, proteinG, carbsG, fatG }
        : null,
    ingredients:
      ingredientsTr !== null && ingredientsEn !== null && ingredientsEl !== null
        ? { tr: ingredientsTr, en: ingredientsEn, el: ingredientsEl }
        : null,
    archivedAt: row.archivedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function categoryData(input: MenuCategoryUpdate): Prisma.MenuCategoryUncheckedUpdateInput {
  return {
    ...(input.slug !== undefined ? { slug: input.slug } : {}),
    ...(input.name !== undefined
      ? { nameTr: input.name.tr, nameEn: input.name.en, nameEl: input.name.el }
      : {}),
    ...(input.description !== undefined
      ? {
          descriptionTr: input.description?.tr ?? null,
          descriptionEn: input.description?.en ?? null,
          descriptionEl: input.description?.el ?? null,
        }
      : {}),
    ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
  };
}

/** Columns behind the optional dish details. */
interface MenuItemDetailColumns {
  portionAmount?: number | null;
  portionUnit?: Portion['unit'] | null;
  kcal?: number | null;
  proteinG?: number | null;
  carbsG?: number | null;
  fatG?: number | null;
  ingredientsTr?: string | null;
  ingredientsEn?: string | null;
  ingredientsEl?: string | null;
}

/** Column values for the optional dish details; `null` clears a whole group. */
function itemDetailsData(input: {
  readonly portion?: Portion | null;
  readonly nutrition?: Nutrition | null;
  readonly ingredients?: LocalizedText | null;
}): MenuItemDetailColumns {
  return {
    ...(input.portion !== undefined
      ? {
          portionAmount: input.portion?.amount ?? null,
          portionUnit: input.portion?.unit ?? null,
        }
      : {}),
    ...(input.nutrition !== undefined
      ? {
          kcal: input.nutrition?.kcal ?? null,
          proteinG: input.nutrition?.proteinG ?? null,
          carbsG: input.nutrition?.carbsG ?? null,
          fatG: input.nutrition?.fatG ?? null,
        }
      : {}),
    ...(input.ingredients !== undefined
      ? {
          ingredientsTr: input.ingredients?.tr ?? null,
          ingredientsEn: input.ingredients?.en ?? null,
          ingredientsEl: input.ingredients?.el ?? null,
        }
      : {}),
  };
}

function itemData(
  input: MenuItemUpdate & { readonly archivedAt?: Date | null },
): Prisma.MenuItemUncheckedUpdateInput {
  return {
    ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}),
    ...(input.slug !== undefined ? { slug: input.slug } : {}),
    ...(input.name !== undefined
      ? { nameTr: input.name.tr, nameEn: input.name.en, nameEl: input.name.el }
      : {}),
    ...(input.description !== undefined
      ? {
          descriptionTr: input.description.tr,
          descriptionEn: input.description.en,
          descriptionEl: input.description.el,
        }
      : {}),
    ...(input.priceMinor !== undefined ? { priceMinor: input.priceMinor } : {}),
    ...(input.allergens !== undefined ? { allergens: { set: input.allergens } } : {}),
    ...(input.dietaryTags !== undefined ? { dietaryTags: { set: input.dietaryTags } } : {}),
    ...(input.isSignature !== undefined ? { isSignature: input.isSignature } : {}),
    ...(input.isAvailable !== undefined ? { isAvailable: input.isAvailable } : {}),
    ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
    ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl } : {}),
    ...itemDetailsData(input),
    ...(input.archivedAt !== undefined ? { archivedAt: input.archivedAt } : {}),
  };
}

/** Display order for categories and dishes (a fresh, mutable array per query). */
const displayOrder = (): { sortOrder?: 'asc'; createdAt?: 'asc' }[] => [
  { sortOrder: 'asc' },
  { createdAt: 'asc' },
];

/* ------------------------------------------------------------- repository */

export class PrismaMenuRepository implements MenuRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listPublishedMenu(): Promise<MenuCategoryWithItems[]> {
    const rows = await this.prisma.menuCategory.findMany({
      where: { isActive: true },
      orderBy: displayOrder(),
      include: { items: { where: { archivedAt: null }, orderBy: displayOrder() } },
    });
    return rows.map((row) => ({
      ...toMenuCategoryRecord(row),
      items: row.items.map(toMenuItemRecord),
    }));
  }

  async listCategories(): Promise<(MenuCategoryRecord & { readonly itemCount: number })[]> {
    const rows = await this.prisma.menuCategory.findMany({
      orderBy: displayOrder(),
      include: { _count: { select: { items: { where: { archivedAt: null } } } } },
    });
    return rows.map((row) => ({ ...toMenuCategoryRecord(row), itemCount: row._count.items }));
  }

  async createCategory(input: MenuCategoryCreate): Promise<MenuCategoryRecord> {
    const row = await translatePrismaErrors(() =>
      this.prisma.menuCategory.create({
        data: {
          slug: input.slug,
          nameTr: input.name.tr,
          nameEn: input.name.en,
          nameEl: input.name.el,
          descriptionTr: input.description?.tr ?? null,
          descriptionEn: input.description?.en ?? null,
          descriptionEl: input.description?.el ?? null,
          sortOrder: input.sortOrder,
          isActive: input.isActive,
        },
      }),
    );
    return toMenuCategoryRecord(row);
  }

  async updateCategory(id: string, patch: MenuCategoryUpdate): Promise<MenuCategoryRecord | null> {
    const row = await nullIfMissing(() =>
      this.prisma.menuCategory.update({ where: { id }, data: categoryData(patch) }),
    );
    return row ? toMenuCategoryRecord(row) : null;
  }

  async listItems(filter: {
    readonly categoryId?: string | undefined;
    readonly includeArchived: boolean;
  }): Promise<MenuItemRecord[]> {
    const rows = await this.prisma.menuItem.findMany({
      where: {
        ...(filter.categoryId !== undefined ? { categoryId: filter.categoryId } : {}),
        ...(filter.includeArchived ? {} : { archivedAt: null }),
      },
      orderBy: [{ categoryId: 'asc' }, ...displayOrder()],
    });
    return rows.map(toMenuItemRecord);
  }

  async findOrderableItems(ids: readonly string[]): Promise<OrderableMenuItem[]> {
    if (ids.length === 0) {
      return [];
    }
    const rows = await this.prisma.menuItem.findMany({
      where: { id: { in: [...ids] }, archivedAt: null },
      include: { category: { select: { isActive: true } } },
    });
    return rows.map((row) => ({
      ...toMenuItemRecord(row),
      categoryIsActive: row.category.isActive,
    }));
  }

  async createItem(input: MenuItemCreate): Promise<MenuItemRecord> {
    const row = await translatePrismaErrors(() =>
      this.prisma.menuItem.create({
        data: {
          categoryId: input.categoryId,
          slug: input.slug,
          nameTr: input.name.tr,
          nameEn: input.name.en,
          nameEl: input.name.el,
          descriptionTr: input.description.tr,
          descriptionEn: input.description.en,
          descriptionEl: input.description.el,
          priceMinor: input.priceMinor,
          allergens: input.allergens,
          dietaryTags: input.dietaryTags,
          isSignature: input.isSignature,
          isAvailable: input.isAvailable,
          sortOrder: input.sortOrder,
          imageUrl: input.imageUrl,
          ...itemDetailsData(input),
        },
      }),
    );
    return toMenuItemRecord(row);
  }

  async updateItem(
    id: string,
    patch: MenuItemUpdate & { readonly archivedAt?: Date | null },
  ): Promise<MenuItemRecord | null> {
    const row = await nullIfMissing(() =>
      this.prisma.menuItem.update({ where: { id }, data: itemData(patch) }),
    );
    return row ? toMenuItemRecord(row) : null;
  }
}
