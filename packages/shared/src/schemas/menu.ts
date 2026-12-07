import * as z from 'zod';

import { allergenSchema, dietaryTagSchema, localeSchema, portionUnitSchema } from '../enums.js';
import { localizedTextResponseSchema, localizedTextSchema } from '../i18n.js';
import { currencySchema, moneyMinorSchema } from '../money.js';
import {
  imageUrlSchema,
  idSchema,
  isoDateTimeSchema,
  slugSchema,
  sortOrderSchema,
  uniqueArraySchema,
} from '../primitives.js';
import { ValidationMessage as M } from '../validation-messages.js';

/* ======================================================== Dish details */

/** Serving size, e.g. 250 g or 330 ml. */
export const portionSchema = z.strictObject({
  amount: z.int({ error: M.INVALID_NUMBER }).min(1, { error: M.INVALID_NUMBER }).max(5_000, {
    error: M.INVALID_NUMBER,
  }),
  unit: portionUnitSchema,
});
export type Portion = z.infer<typeof portionSchema>;

const gramsSchema = z
  .int({ error: M.INVALID_NUMBER })
  .min(0, { error: M.INVALID_NUMBER })
  .max(1_000, { error: M.INVALID_NUMBER });

/** Approximate nutrition for one portion: energy in kcal, macronutrients in grams. */
export const nutritionSchema = z.strictObject({
  kcal: z
    .int({ error: M.INVALID_NUMBER })
    .min(0, { error: M.INVALID_NUMBER })
    .max(5_000, { error: M.INVALID_NUMBER }),
  proteinG: gramsSchema,
  carbsG: gramsSchema,
  fatG: gramsSchema,
});
export type Nutrition = z.infer<typeof nutritionSchema>;

/* ================================================================ Public */

/** GET /menu?locale=el — query string. Falls back to Accept-Language when omitted. */
export const menuQuerySchema = z.object({
  locale: localeSchema.optional(),
});
export type MenuQuery = z.infer<typeof menuQuerySchema>;

/** A dish as shown to guests, already resolved to one language. */
export const menuItemSchema = z.object({
  id: idSchema,
  slug: z.string(),
  categoryId: idSchema,
  name: z.string(),
  description: z.string(),
  priceMinor: moneyMinorSchema,
  currency: currencySchema,
  allergens: z.array(allergenSchema),
  dietaryTags: z.array(dietaryTagSchema),
  isSignature: z.boolean(),
  isAvailable: z.boolean(),
  imageUrl: z.string().nullable(),
  portion: portionSchema.nullable(),
  nutrition: nutritionSchema.nullable(),
  /** Comma-separated ingredient list in the requested language. */
  ingredients: z.string().nullable(),
});
export type MenuItem = z.infer<typeof menuItemSchema>;

export const menuCategorySchema = z.object({
  id: idSchema,
  slug: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  items: z.array(menuItemSchema),
});
export type MenuCategory = z.infer<typeof menuCategorySchema>;

export const menuSchema = z.object({
  locale: localeSchema,
  categories: z.array(menuCategorySchema),
});
export type Menu = z.infer<typeof menuSchema>;

/* ========================================================= Admin — write */

const menuCategoryFields = {
  slug: slugSchema,
  name: localizedTextSchema({ max: 60 }),
  description: localizedTextSchema({ max: 240, multiline: true }).nullable(),
  sortOrder: sortOrderSchema,
  isActive: z.boolean(),
};

export const menuCategoryCreateSchema = z.strictObject({
  ...menuCategoryFields,
  description: menuCategoryFields.description.default(null),
  sortOrder: menuCategoryFields.sortOrder.default(0),
  isActive: menuCategoryFields.isActive.default(true),
});
export type MenuCategoryCreateInput = z.input<typeof menuCategoryCreateSchema>;
export type MenuCategoryCreate = z.output<typeof menuCategoryCreateSchema>;

export const menuCategoryUpdateSchema = z
  .strictObject(menuCategoryFields)
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, { error: M.NO_CHANGES });
export type MenuCategoryUpdate = z.output<typeof menuCategoryUpdateSchema>;

const menuItemFields = {
  categoryId: idSchema,
  slug: slugSchema,
  name: localizedTextSchema({ max: 80 }),
  description: localizedTextSchema({ max: 400, multiline: true }),
  /** Set by staff only. Order endpoints never accept a price from the client. */
  priceMinor: moneyMinorSchema.min(1, { error: M.INVALID_PRICE }),
  allergens: uniqueArraySchema(allergenSchema, allergenSchema.options.length),
  dietaryTags: uniqueArraySchema(dietaryTagSchema, dietaryTagSchema.options.length),
  isSignature: z.boolean(),
  isAvailable: z.boolean(),
  sortOrder: sortOrderSchema,
  imageUrl: imageUrlSchema.nullable(),
  portion: portionSchema.nullable(),
  nutrition: nutritionSchema.nullable(),
  ingredients: localizedTextSchema({ max: 400 }).nullable(),
};

export const menuItemCreateSchema = z.strictObject({
  ...menuItemFields,
  allergens: menuItemFields.allergens.default([]),
  dietaryTags: menuItemFields.dietaryTags.default([]),
  isSignature: menuItemFields.isSignature.default(false),
  isAvailable: menuItemFields.isAvailable.default(true),
  sortOrder: menuItemFields.sortOrder.default(0),
  imageUrl: menuItemFields.imageUrl.default(null),
  portion: menuItemFields.portion.default(null),
  nutrition: menuItemFields.nutrition.default(null),
  ingredients: menuItemFields.ingredients.default(null),
});
export type MenuItemCreateInput = z.input<typeof menuItemCreateSchema>;
export type MenuItemCreate = z.output<typeof menuItemCreateSchema>;

export const menuItemUpdateSchema = z
  .strictObject(menuItemFields)
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, { error: M.NO_CHANGES });
export type MenuItemUpdate = z.output<typeof menuItemUpdateSchema>;

/** Quick "86 this dish" toggle used during service. */
export const menuItemAvailabilitySchema = z.strictObject({
  isAvailable: z.boolean(),
});
export type MenuItemAvailability = z.output<typeof menuItemAvailabilitySchema>;

/* ========================================================== Admin — read */

export const menuCategoryAdminSchema = z.object({
  id: idSchema,
  slug: z.string(),
  name: localizedTextResponseSchema,
  description: localizedTextResponseSchema.nullable(),
  sortOrder: z.int(),
  isActive: z.boolean(),
  itemCount: z.int().min(0),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});
export type MenuCategoryAdmin = z.infer<typeof menuCategoryAdminSchema>;

export const menuItemAdminSchema = z.object({
  id: idSchema,
  categoryId: idSchema,
  slug: z.string(),
  name: localizedTextResponseSchema,
  description: localizedTextResponseSchema,
  priceMinor: moneyMinorSchema,
  currency: currencySchema,
  allergens: z.array(allergenSchema),
  dietaryTags: z.array(dietaryTagSchema),
  isSignature: z.boolean(),
  isAvailable: z.boolean(),
  sortOrder: z.int(),
  imageUrl: z.string().nullable(),
  portion: portionSchema.nullable(),
  nutrition: nutritionSchema.nullable(),
  ingredients: localizedTextResponseSchema.nullable(),
  /** Archived dishes are hidden everywhere but kept for the order history that references them. */
  archivedAt: isoDateTimeSchema.nullable(),
  createdAt: isoDateTimeSchema,
  updatedAt: isoDateTimeSchema,
});
export type MenuItemAdmin = z.infer<typeof menuItemAdminSchema>;

/** GET /admin/menu/items?categoryId=…&includeArchived=true */
export const menuItemListQuerySchema = z.object({
  categoryId: idSchema.optional(),
  includeArchived: z
    .enum(['true', 'false'])
    .transform((value) => value === 'true')
    .default(false),
});
export type MenuItemListQuery = z.output<typeof menuItemListQuerySchema>;
