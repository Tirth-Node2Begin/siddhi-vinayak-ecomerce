-- The Instagram post behind an imported product, and who confirmed the facts. For staff only: the website's database
-- user has no right on this table.
CREATE TABLE product_sources (
  productId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  -- the key of its row in leads.csv: one row gives one product, once
  sourceKey VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  sourceUrl VARCHAR(300) NOT NULL,
  confirmedOn DATE NOT NULL,
  confirmedById CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  createdAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (productId),
  UNIQUE INDEX product_sources_sourceKey_key (sourceKey),
  CONSTRAINT product_sources_productId_fkey FOREIGN KEY (productId) REFERENCES products (id),
  CONSTRAINT product_sources_confirmedById_fkey FOREIGN KEY (confirmedById) REFERENCES staff (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;
