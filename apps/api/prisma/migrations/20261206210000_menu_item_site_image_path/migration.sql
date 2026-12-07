-- Menu photos may also be files the web app serves itself under /images/
-- (mirrors imageUrlSchema / SITE_IMAGE_PATH_REGEX in @krokos/shared).
ALTER TABLE "menu_items" DROP CONSTRAINT "menu_items_image_url_https_check";

ALTER TABLE "menu_items"
    ADD CONSTRAINT "menu_items_image_url_check" CHECK (
        "image_url" IS NULL
        OR "image_url" LIKE 'https://%'
        OR "image_url" ~ '^/images/([a-z0-9][a-z0-9_-]*/)*[a-z0-9][a-z0-9_-]*\.(webp|avif|jpe?g|png)$'
    );
