-- The CRM no longer asks for a brand (client request, 31-12-2026). Products that have one keep it.
ALTER TABLE products MODIFY brandId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL;
