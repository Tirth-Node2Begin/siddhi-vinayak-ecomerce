-- What the website needs from the CRM: how a product is sold, and the enquiries that visitors send.
ALTER TABLE products
  ADD COLUMN sellingMode ENUM('BUY_ONLINE', 'REQUEST_QUOTE') NOT NULL DEFAULT 'BUY_ONLINE' AFTER unit,
  ADD COLUMN leadTime VARCHAR(80) NULL AFTER sellingMode;

CREATE TABLE enquiries (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  enquiryNumber VARCHAR(20) NOT NULL,
  kind ENUM('MESSAGE', 'QUOTE') NOT NULL,
  status ENUM('NEW', 'IN_PROGRESS', 'QUOTED', 'WON', 'CLOSED') NOT NULL DEFAULT 'NEW',
  name VARCHAR(120) NOT NULL,
  mobile VARCHAR(13) NOT NULL,
  email VARCHAR(254) NULL,
  message VARCHAR(2000) NOT NULL,
  productId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  variantId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  -- as they were when the visitor asked
  productName VARCHAR(200) NULL,
  variantLabel VARCHAR(120) NULL,
  sku VARCHAR(40) NULL,
  unit ENUM('PIECE', 'METRE', 'COIL', 'SET') NULL,
  quantity INTEGER NULL,
  assignedToId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  createdAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  updatedAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE INDEX enquiries_enquiryNumber_key (enquiryNumber),
  INDEX enquiries_status_createdAt_idx (status, createdAt),
  INDEX enquiries_createdAt_idx (createdAt),
  CONSTRAINT enquiries_productId_fkey FOREIGN KEY (productId) REFERENCES products (id),
  CONSTRAINT enquiries_variantId_fkey FOREIGN KEY (variantId) REFERENCES product_variants (id),
  CONSTRAINT enquiries_assignedToId_fkey FOREIGN KEY (assignedToId) REFERENCES staff (id),
  CONSTRAINT ck_enquiries_mobile CHECK (mobile REGEXP '^[+]91[6-9][0-9]{9}$'),
  CONSTRAINT ck_enquiries_quote CHECK (kind <> 'QUOTE' OR productName IS NOT NULL),
  CONSTRAINT ck_enquiries_quantity CHECK (quantity IS NULL OR quantity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

-- What staff did with an enquiry, oldest first
CREATE TABLE enquiry_events (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  enquiryId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  staffId CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  fromStatus ENUM('NEW', 'IN_PROGRESS', 'QUOTED', 'WON', 'CLOSED') NULL,
  toStatus ENUM('NEW', 'IN_PROGRESS', 'QUOTED', 'WON', 'CLOSED') NULL,
  note VARCHAR(1000) NULL,
  createdAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  INDEX enquiry_events_enquiryId_createdAt_idx (enquiryId, createdAt),
  CONSTRAINT enquiry_events_enquiryId_fkey FOREIGN KEY (enquiryId) REFERENCES enquiries (id),
  CONSTRAINT enquiry_events_staffId_fkey FOREIGN KEY (staffId) REFERENCES staff (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;
