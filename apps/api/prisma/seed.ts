/**
 * Idempotent seed: creates the opening menu and the first administrator.
 *
 *   pnpm db:seed
 *
 * Existing rows are never overwritten, so running it again after staff have
 * edited prices or descriptions in the admin panel changes nothing. The one
 * exceptions: a seeded dish with no photo gets its bundled photo, and one with
 * no portion, nutrition and ingredients yet gets the seeded details.
 */
import { PrismaClient } from '@prisma/client';

import { emailSchema, newPasswordSchema, personNameSchema } from '@krokos/shared';

import { argon2PasswordHasher } from '../src/lib/password.js';
import { SEED_MENU, seedMenuImageUrl } from './seed-data.js';
import { SEED_MENU_DETAILS } from './seed-details.js';

const log = (message: string): void => {
  process.stdout.write(`[seed] ${message}\n`);
};

/** Portion, nutrition and ingredient columns for a seeded dish. */
function detailColumns(slug: string) {
  const details = SEED_MENU_DETAILS[slug];
  if (!details) {
    throw new Error(`seed-details.ts has no entry for "${slug}"`);
  }
  const { portion, nutrition, ingredients } = details;
  return {
    portionAmount: portion.amount,
    portionUnit: portion.unit,
    kcal: nutrition.kcal,
    proteinG: nutrition.proteinG,
    carbsG: nutrition.carbsG,
    fatG: nutrition.fatG,
    ingredientsTr: ingredients.tr,
    ingredientsEn: ingredients.en,
    ingredientsEl: ingredients.el,
  };
}

async function seedMenu(prisma: PrismaClient): Promise<void> {
  let categoriesCreated = 0;
  let itemsCreated = 0;
  let itemsSkipped = 0;
  let photosAdded = 0;
  let detailsAdded = 0;

  for (const [categoryIndex, category] of SEED_MENU.entries()) {
    const existingCategory = await prisma.menuCategory.findUnique({
      where: { slug: category.slug },
      select: { id: true },
    });
    const categoryId =
      existingCategory?.id ??
      (
        await prisma.menuCategory.create({
          data: {
            slug: category.slug,
            nameTr: category.name.tr,
            nameEn: category.name.en,
            nameEl: category.name.el,
            descriptionTr: category.description?.tr ?? null,
            descriptionEn: category.description?.en ?? null,
            descriptionEl: category.description?.el ?? null,
            sortOrder: categoryIndex * 10,
          },
          select: { id: true },
        })
      ).id;
    if (!existingCategory) {
      categoriesCreated += 1;
    }

    for (const [itemIndex, item] of category.items.entries()) {
      const imageUrl = seedMenuImageUrl(item.slug);
      const details = detailColumns(item.slug);
      const exists = await prisma.menuItem.findUnique({
        where: { slug: item.slug },
        select: {
          id: true,
          imageUrl: true,
          portionAmount: true,
          kcal: true,
          ingredientsTr: true,
        },
      });
      if (exists) {
        itemsSkipped += 1;
        if (exists.imageUrl === null) {
          await prisma.menuItem.update({ where: { id: exists.id }, data: { imageUrl } });
          photosAdded += 1;
        }
        const hasNoDetails =
          exists.portionAmount === null && exists.kcal === null && exists.ingredientsTr === null;
        if (hasNoDetails) {
          await prisma.menuItem.update({ where: { id: exists.id }, data: details });
          detailsAdded += 1;
        }
        continue;
      }
      await prisma.menuItem.create({
        data: {
          categoryId,
          slug: item.slug,
          nameTr: item.name.tr,
          nameEn: item.name.en,
          nameEl: item.name.el,
          descriptionTr: item.description.tr,
          descriptionEn: item.description.en,
          descriptionEl: item.description.el,
          priceMinor: item.priceMinor,
          allergens: [...item.allergens],
          dietaryTags: [...item.dietaryTags],
          isSignature: item.isSignature ?? false,
          imageUrl,
          ...details,
          sortOrder: itemIndex * 10,
        },
      });
      itemsCreated += 1;
    }
  }

  log(
    `menu: ${String(categoriesCreated)} categories and ${String(itemsCreated)} dishes created, ` +
      `${String(itemsSkipped)} dishes already present, ${String(photosAdded)} photos added, ` +
      `${String(detailsAdded)} dish details added`,
  );
}

async function seedAdministrator(prisma: PrismaClient): Promise<void> {
  const rawEmail = process.env['ADMIN_SEED_EMAIL'];
  const rawPassword = process.env['ADMIN_SEED_PASSWORD'];
  if (!rawEmail || !rawPassword) {
    log('admin: ADMIN_SEED_EMAIL / ADMIN_SEED_PASSWORD not set — skipped');
    return;
  }

  const email = emailSchema.safeParse(rawEmail);
  const password = newPasswordSchema.safeParse(rawPassword);
  if (!email.success || !password.success) {
    throw new Error(
      'ADMIN_SEED_EMAIL must be an e-mail and ADMIN_SEED_PASSWORD at least 12 characters',
    );
  }
  if (process.env['NODE_ENV'] === 'production' && password.data.includes('change-me')) {
    throw new Error(
      'Refusing to create an administrator with the .env.example password in production',
    );
  }

  const existing = await prisma.user.findUnique({
    where: { email: email.data },
    select: { id: true },
  });
  if (existing) {
    log(`admin: ${email.data} already exists — password left unchanged`);
    return;
  }

  const fullName = personNameSchema.parse(process.env['ADMIN_SEED_NAME'] ?? 'KROKOS Admin');
  await prisma.user.create({
    data: {
      email: email.data,
      fullName,
      role: 'ADMIN',
      passwordHash: await argon2PasswordHasher.hash(password.data),
    },
  });
  log(`admin: created ${email.data}`);
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    await seedMenu(prisma);
    await seedAdministrator(prisma);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error('[seed] failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
