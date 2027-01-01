-- Which migration files have been run (scripts in backend/database/migrations)
CREATE TABLE schema_migrations (
  name VARCHAR(100) NOT NULL PRIMARY KEY,
  appliedAt DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE utf8mb4_unicode_ci;

-- "Only one" rules. MySQL has no partial unique index, so a generated flag is 1 when the rule
-- applies and NULL when it doesn't. Rows with NULL never clash in a unique index.
ALTER TABLE retailer_documents
  ADD COLUMN activeFlag TINYINT AS (IF(supersededAt IS NULL, 1, NULL)) VIRTUAL,
  ADD UNIQUE INDEX ux_retailer_documents_active_kind (retailerProfileId, kind, activeFlag);
ALTER TABLE addresses
  ADD COLUMN defaultFlag TINYINT AS (IF(isDefault, 1, NULL)) VIRTUAL,
  ADD UNIQUE INDEX ux_addresses_one_default (userId, defaultFlag);
ALTER TABLE purchases
  ADD COLUMN liveFlag TINYINT AS (IF(status <> 'CANCELLED', 1, NULL)) VIRTUAL,
  ADD UNIQUE INDEX ux_purchases_vendor_invoice (vendorId, vendorInvoiceNumber, liveFlag);

-- Users and retailers
ALTER TABLE users ADD CONSTRAINT ck_users_mobile CHECK (mobile REGEXP '^[+]91[6-9][0-9]{9}$');
ALTER TABLE retailer_profiles ADD CONSTRAINT ck_rp_gstin CHECK (gstin REGEXP '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$');
ALTER TABLE retailer_profiles ADD CONSTRAINT ck_rp_pan_matches_gstin CHECK (pan = SUBSTRING(gstin, 3, 10));
ALTER TABLE retailer_profiles ADD CONSTRAINT ck_rp_pincode CHECK (pincode REGEXP '^[1-9][0-9]{5}$');
ALTER TABLE retailer_profiles ADD CONSTRAINT ck_rp_rejection_reason CHECK (status <> 'REJECTED' OR rejectionReason IS NOT NULL);
ALTER TABLE addresses ADD CONSTRAINT ck_addr_pincode CHECK (pincode REGEXP '^[1-9][0-9]{5}$');

-- Catalogue. Prices are either both empty (not priced yet) or both set and above 0.
ALTER TABLE products ADD CONSTRAINT ck_products_gst CHECK (gstRateBp BETWEEN 0 AND 4000);
ALTER TABLE products ADD CONSTRAINT ck_products_hsn CHECK (hsnCode REGEXP '^[0-9]{4}([0-9]{2}){0,2}$');
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_prices_together CHECK ((customerPricePaise IS NULL) = (retailerPricePaise IS NULL));
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_prices_positive CHECK (customerPricePaise IS NULL OR (customerPricePaise > 0 AND retailerPricePaise > 0));
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_retailer_le_customer CHECK (retailerPricePaise <= customerPricePaise);
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_mrp CHECK (mrpPaise IS NULL OR mrpPaise >= customerPricePaise);
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_stock_non_negative CHECK (stockOnHand >= 0);
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_low_stock CHECK (lowStockLevel >= 0);
ALTER TABLE product_variants ADD CONSTRAINT ck_pv_cost CHECK (costPricePaise IS NULL OR costPricePaise >= 0);
ALTER TABLE cart_items ADD CONSTRAINT ck_cart_qty CHECK (quantity BETWEEN 1 AND 9999);

-- Orders and money
ALTER TABLE orders ADD CONSTRAINT ck_orders_total_non_negative CHECK (totalPaise >= 0);
ALTER TABLE orders ADD CONSTRAINT ck_orders_ewaybill CHECK (ewayBillNumber IS NULL OR ewayBillNumber REGEXP '^[0-9]{12}$');
ALTER TABLE orders ADD CONSTRAINT ck_orders_tax_split CHECK (
  (taxType = 'INTRA_STATE' AND igstPaise = 0) OR (taxType = 'INTER_STATE' AND cgstPaise = 0 AND sgstPaise = 0));
ALTER TABLE orders ADD CONSTRAINT ck_orders_cancelled CHECK (status <> 'CANCELLED' OR (cancelledAt IS NOT NULL AND cancelledBy IS NOT NULL));
ALTER TABLE order_items ADD CONSTRAINT ck_oi_qty CHECK (quantity > 0);
ALTER TABLE order_items ADD CONSTRAINT ck_oi_returned CHECK (returnedQuantity BETWEEN 0 AND quantity);
ALTER TABLE order_items ADD CONSTRAINT ck_oi_math CHECK (taxablePaise = unitPricePaise * quantity);
ALTER TABLE payments ADD CONSTRAINT ck_pay_amount CHECK (amountPaise > 0);
ALTER TABLE refunds ADD CONSTRAINT ck_ref_amount CHECK (amountPaise > 0);

-- Stock and purchases
ALTER TABLE stock_movements ADD CONSTRAINT ck_sm_nonzero CHECK (quantityChange <> 0);
ALTER TABLE stock_movements ADD CONSTRAINT ck_sm_after CHECK (stockAfter >= 0);
ALTER TABLE stock_movements ADD CONSTRAINT ck_sm_adjust_reason CHECK (type <> 'ADJUSTMENT' OR adjustmentReason IS NOT NULL);
ALTER TABLE purchase_items ADD CONSTRAINT ck_pi_qty CHECK (quantity > 0);
ALTER TABLE purchase_items ADD CONSTRAINT ck_pi_cost CHECK (costPricePaise >= 0);
