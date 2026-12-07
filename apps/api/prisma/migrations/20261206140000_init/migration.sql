-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'STAFF');

-- CreateEnum
CREATE TYPE "Locale" AS ENUM ('tr', 'en', 'el');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'CONFIRMED', 'PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ReservationStatus" AS ENUM ('PENDING', 'CONFIRMED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

-- CreateEnum
CREATE TYPE "FulfillmentType" AS ENUM ('PICKUP', 'DELIVERY');

-- CreateEnum
CREATE TYPE "SeatingArea" AS ENUM ('INDOOR', 'TERRACE', 'BAR');

-- CreateEnum
CREATE TYPE "Allergen" AS ENUM ('GLUTEN', 'CRUSTACEANS', 'EGGS', 'FISH', 'PEANUTS', 'SOYBEANS', 'MILK', 'TREE_NUTS', 'CELERY', 'MUSTARD', 'SESAME', 'SULPHITES', 'LUPIN', 'MOLLUSCS');

-- CreateEnum
CREATE TYPE "DietaryTag" AS ENUM ('VEGETARIAN', 'VEGAN', 'GLUTEN_FREE', 'SPICY');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(254) NOT NULL,
    "full_name" VARCHAR(80) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'STAFF',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "last_login_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "family_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "replaced_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_categories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "slug" VARCHAR(80) NOT NULL,
    "name_tr" VARCHAR(60) NOT NULL,
    "name_en" VARCHAR(60) NOT NULL,
    "name_el" VARCHAR(60) NOT NULL,
    "description_tr" VARCHAR(240),
    "description_en" VARCHAR(240),
    "description_el" VARCHAR(240),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "menu_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "category_id" UUID NOT NULL,
    "slug" VARCHAR(80) NOT NULL,
    "name_tr" VARCHAR(80) NOT NULL,
    "name_en" VARCHAR(80) NOT NULL,
    "name_el" VARCHAR(80) NOT NULL,
    "description_tr" VARCHAR(400) NOT NULL,
    "description_en" VARCHAR(400) NOT NULL,
    "description_el" VARCHAR(400) NOT NULL,
    "price_minor" INTEGER NOT NULL,
    "allergens" "Allergen"[] DEFAULT ARRAY[]::"Allergen"[],
    "dietary_tags" "DietaryTag"[] DEFAULT ARRAY[]::"DietaryTag"[],
    "is_signature" BOOLEAN NOT NULL DEFAULT false,
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "image_url" VARCHAR(2048),
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "menu_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(12) NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'PENDING',
    "date" DATE NOT NULL,
    "start_minute" INTEGER NOT NULL,
    "party_size" INTEGER NOT NULL,
    "seating_preference" "SeatingArea",
    "seating_area" "SeatingArea",
    "guest_name" VARCHAR(80) NOT NULL,
    "guest_email" VARCHAR(254) NOT NULL,
    "guest_phone" VARCHAR(16) NOT NULL,
    "special_requests" VARCHAR(500),
    "locale" "Locale" NOT NULL,
    "marketing_opt_in" BOOLEAN NOT NULL DEFAULT false,
    "privacy_notice_accepted_at" TIMESTAMPTZ(3) NOT NULL,
    "internal_note" VARCHAR(500),
    "cancellation_reason" VARCHAR(300),
    "cancelled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "orders" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(12) NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "fulfillment_type" "FulfillmentType" NOT NULL,
    "customer_name" VARCHAR(80) NOT NULL,
    "customer_email" VARCHAR(254) NOT NULL,
    "customer_phone" VARCHAR(16) NOT NULL,
    "delivery_line1" VARCHAR(120),
    "delivery_line2" VARCHAR(120),
    "delivery_district" VARCHAR(60),
    "delivery_city" VARCHAR(60),
    "delivery_postal_code" VARCHAR(5),
    "delivery_directions" VARCHAR(200),
    "notes" VARCHAR(300),
    "locale" "Locale" NOT NULL,
    "marketing_opt_in" BOOLEAN NOT NULL DEFAULT false,
    "privacy_notice_accepted_at" TIMESTAMPTZ(3) NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'TRY',
    "subtotal_minor" INTEGER NOT NULL,
    "delivery_fee_minor" INTEGER NOT NULL,
    "total_minor" INTEGER NOT NULL,
    "idempotency_key" UUID,
    "request_hash" CHAR(64),
    "cancellation_reason" VARCHAR(300),
    "cancelled_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "order_id" UUID NOT NULL,
    "menu_item_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "name_snapshot" VARCHAR(80) NOT NULL,
    "unit_price_minor" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "line_total_minor" INTEGER NOT NULL,
    "note" VARCHAR(140),

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "menu_categories_slug_key" ON "menu_categories"("slug");

-- CreateIndex
CREATE INDEX "menu_categories_sort_order_idx" ON "menu_categories"("sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "menu_items_slug_key" ON "menu_items"("slug");

-- CreateIndex
CREATE INDEX "menu_items_category_id_sort_order_idx" ON "menu_items"("category_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "reservations_code_key" ON "reservations"("code");

-- CreateIndex
CREATE INDEX "reservations_date_status_idx" ON "reservations"("date", "status");

-- CreateIndex
CREATE INDEX "reservations_guest_email_idx" ON "reservations"("guest_email");

-- CreateIndex
CREATE INDEX "reservations_created_at_idx" ON "reservations"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "orders_code_key" ON "orders"("code");

-- CreateIndex
CREATE UNIQUE INDEX "orders_idempotency_key_key" ON "orders"("idempotency_key");

-- CreateIndex
CREATE INDEX "orders_status_created_at_idx" ON "orders"("status", "created_at");

-- CreateIndex
CREATE INDEX "orders_created_at_idx" ON "orders"("created_at");

-- CreateIndex
CREATE INDEX "orders_customer_email_idx" ON "orders"("customer_email");

-- CreateIndex
CREATE INDEX "order_items_menu_item_id_idx" ON "order_items"("menu_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "order_items_order_id_position_key" ON "order_items"("order_id", "position");

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_items" ADD CONSTRAINT "menu_items_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "menu_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- =============================================================================
-- Integrity rules Prisma's schema language cannot express. They are the last
-- line of defence: the API validates the same rules first, so a violation
-- here means a bug, never user input.
-- =============================================================================

-- Staff
ALTER TABLE "users"
    ADD CONSTRAINT "users_email_lowercase_check" CHECK ("email" = lower("email"));

-- Menu
ALTER TABLE "menu_categories"
    ADD CONSTRAINT "menu_categories_description_all_or_none_check" CHECK (
        ("description_tr" IS NULL) = ("description_en" IS NULL)
        AND ("description_en" IS NULL) = ("description_el" IS NULL)
    ),
    ADD CONSTRAINT "menu_categories_sort_order_check" CHECK ("sort_order" >= 0);

ALTER TABLE "menu_items"
    ADD CONSTRAINT "menu_items_price_minor_check" CHECK ("price_minor" > 0 AND "price_minor" <= 100000000),
    ADD CONSTRAINT "menu_items_sort_order_check" CHECK ("sort_order" >= 0),
    ADD CONSTRAINT "menu_items_image_url_https_check" CHECK ("image_url" IS NULL OR "image_url" LIKE 'https://%');

-- Reservations
ALTER TABLE "reservations"
    ADD CONSTRAINT "reservations_start_minute_check" CHECK ("start_minute" >= 0 AND "start_minute" < 1440),
    ADD CONSTRAINT "reservations_party_size_check" CHECK ("party_size" > 0),
    ADD CONSTRAINT "reservations_cancelled_consistency_check" CHECK (
        ("status" = 'CANCELLED') = ("cancelled_at" IS NOT NULL)
    );

-- Orders
ALTER TABLE "orders"
    ADD CONSTRAINT "orders_amounts_check" CHECK (
        "subtotal_minor" >= 0
        AND "delivery_fee_minor" >= 0
        AND "total_minor" = "subtotal_minor" + "delivery_fee_minor"
    ),
    ADD CONSTRAINT "orders_delivery_address_check" CHECK (
        CASE "fulfillment_type"
            WHEN 'DELIVERY' THEN "delivery_line1" IS NOT NULL
                AND "delivery_district" IS NOT NULL
                AND "delivery_city" IS NOT NULL
            ELSE "delivery_line1" IS NULL
                AND "delivery_line2" IS NULL
                AND "delivery_district" IS NULL
                AND "delivery_city" IS NULL
                AND "delivery_postal_code" IS NULL
                AND "delivery_directions" IS NULL
        END
    ),
    ADD CONSTRAINT "orders_idempotency_pair_check" CHECK (
        ("idempotency_key" IS NULL) = ("request_hash" IS NULL)
    ),
    ADD CONSTRAINT "orders_cancelled_consistency_check" CHECK (
        ("status" = 'CANCELLED') = ("cancelled_at" IS NOT NULL)
    );

ALTER TABLE "order_items"
    ADD CONSTRAINT "order_items_quantity_check" CHECK ("quantity" > 0),
    ADD CONSTRAINT "order_items_unit_price_check" CHECK ("unit_price_minor" > 0),
    ADD CONSTRAINT "order_items_line_total_check" CHECK ("line_total_minor" = "unit_price_minor" * "quantity"),
    ADD CONSTRAINT "order_items_position_check" CHECK ("position" >= 0);
