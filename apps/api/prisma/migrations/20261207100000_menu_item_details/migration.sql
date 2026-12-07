-- Dish details shown in the menu's dish dialog: serving size, approximate
-- nutrition per portion and a translated ingredient list. Mirrors
-- portionSchema / nutritionSchema / menuItemFields.ingredients in @krokos/shared.

-- CreateEnum
CREATE TYPE "PortionUnit" AS ENUM ('G', 'ML');

-- AlterTable
ALTER TABLE "menu_items"
    ADD COLUMN "portion_amount" INTEGER,
    ADD COLUMN "portion_unit" "PortionUnit",
    ADD COLUMN "kcal" INTEGER,
    ADD COLUMN "protein_g" INTEGER,
    ADD COLUMN "carbs_g" INTEGER,
    ADD COLUMN "fat_g" INTEGER,
    ADD COLUMN "ingredients_tr" VARCHAR(400),
    ADD COLUMN "ingredients_en" VARCHAR(400),
    ADD COLUMN "ingredients_el" VARCHAR(400);

ALTER TABLE "menu_items"
    ADD CONSTRAINT "menu_items_portion_check" CHECK (
        ("portion_amount" IS NULL AND "portion_unit" IS NULL)
        OR ("portion_amount" BETWEEN 1 AND 5000 AND "portion_unit" IS NOT NULL)
    ),
    ADD CONSTRAINT "menu_items_nutrition_check" CHECK (
        ("kcal" IS NULL AND "protein_g" IS NULL AND "carbs_g" IS NULL AND "fat_g" IS NULL)
        OR (
            "kcal" BETWEEN 0 AND 5000
            AND "protein_g" BETWEEN 0 AND 1000
            AND "carbs_g" BETWEEN 0 AND 1000
            AND "fat_g" BETWEEN 0 AND 1000
        )
    ),
    ADD CONSTRAINT "menu_items_ingredients_check" CHECK (
        ("ingredients_tr" IS NULL AND "ingredients_en" IS NULL AND "ingredients_el" IS NULL)
        OR ("ingredients_tr" IS NOT NULL AND "ingredients_en" IS NOT NULL AND "ingredients_el" IS NOT NULL)
    );
