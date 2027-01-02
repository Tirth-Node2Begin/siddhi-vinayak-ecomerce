-- Buyer accounts and orders of the website move into this database. These are the fields that had no place yet.
ALTER TABLE users
  ADD COLUMN businessName VARCHAR(160) NULL AFTER email,
  ADD COLUMN gstin CHAR(15) NULL AFTER businessName,
  -- a small square JPEG as a data: address, made in the buyer's browser
  ADD COLUMN photo MEDIUMTEXT NULL AFTER gstin;

-- what the buyer wrote next to one line, such as how to cut a cable
ALTER TABLE order_items ADD COLUMN note VARCHAR(200) NULL AFTER returnedQuantity;

-- The website takes no payment: staff confirm stock, price and delivery first, and agree there how it is paid.
ALTER TABLE orders MODIFY paymentMethod ENUM('ONLINE', 'COD', 'ON_CONFIRMATION') NOT NULL;
