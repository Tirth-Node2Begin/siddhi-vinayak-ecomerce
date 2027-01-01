<?php

declare(strict_types=1);

namespace Tests\Database;

use App\Support\Db;
use App\Support\Uuid;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Tests\TestDatabase;

/** What the database itself refuses (database.md §7). Every test works on rows of its own, which are taken back. */
final class RulesTest extends TestCase
{
    /** One change for each rule in the migrations that breaks only that rule */
    private const BAD_CHANGES = [
        'ck_users_mobile' => "UPDATE users SET mobile = '+915998320254'",
        'ck_rp_gstin' => "UPDATE retailer_profiles SET gstin = '24ABCDE1234F1Y6'",
        'ck_rp_pan_matches_gstin' => "UPDATE retailer_profiles SET pan = 'ABCDE1235F'",
        'ck_rp_pincode' => "UPDATE retailer_profiles SET pincode = '090001'",
        'ck_rp_rejection_reason' => "UPDATE retailer_profiles SET status = 'REJECTED'",
        'ck_addr_pincode' => "UPDATE addresses SET pincode = '39000A'",
        'ck_products_gst' => 'UPDATE products SET gstRateBp = 4001',
        'ck_products_hsn' => "UPDATE products SET hsnCode = '85444'",
        'ck_pv_prices_together' => 'UPDATE product_variants SET retailerPricePaise = NULL',
        'ck_pv_prices_positive' => 'UPDATE product_variants SET retailerPricePaise = 0',
        'ck_pv_retailer_le_customer' => 'UPDATE product_variants SET retailerPricePaise = customerPricePaise + 1',
        'ck_pv_mrp' => 'UPDATE product_variants SET mrpPaise = customerPricePaise - 1',
        'ck_pv_stock_non_negative' => 'UPDATE product_variants SET stockOnHand = -1',
        'ck_pv_low_stock' => 'UPDATE product_variants SET lowStockLevel = -1',
        'ck_pv_cost' => 'UPDATE product_variants SET costPricePaise = -1',
        'ck_cart_qty' => 'UPDATE cart_items SET quantity = 10000',
        'ck_orders_total_non_negative' => 'UPDATE orders SET totalPaise = -1',
        'ck_orders_ewaybill' => "UPDATE orders SET ewayBillNumber = '12345678901'",
        'ck_orders_tax_split' => 'UPDATE orders SET igstPaise = 1',
        'ck_orders_cancelled' => "UPDATE orders SET status = 'CANCELLED', cancelledAt = NOW(6)",
        'ck_oi_qty' => 'UPDATE order_items SET quantity = 0, taxablePaise = 0',
        'ck_oi_returned' => 'UPDATE order_items SET returnedQuantity = quantity + 1',
        'ck_oi_math' => 'UPDATE order_items SET taxablePaise = taxablePaise + 1',
        'ck_pay_amount' => 'UPDATE payments SET amountPaise = 0',
        'ck_ref_amount' => 'UPDATE refunds SET amountPaise = 0',
        'ck_sm_nonzero' => "INSERT INTO stock_movements (id, variantId, type, quantityChange, stockAfter) SELECT UUID(), id, 'RETURN', 0, 5 FROM product_variants",
        'ck_sm_after' => "INSERT INTO stock_movements (id, variantId, type, quantityChange, stockAfter) SELECT UUID(), id, 'ORDER_PLACED', -1, -1 FROM product_variants",
        'ck_sm_adjust_reason' => "INSERT INTO stock_movements (id, variantId, type, quantityChange, stockAfter) SELECT UUID(), id, 'ADJUSTMENT', 1, 6 FROM product_variants",
        'ck_pi_qty' => 'UPDATE purchase_items SET quantity = 0',
        'ck_enquiries_mobile' => "UPDATE enquiries SET mobile = '9998320254'",
        'ck_enquiries_quote' => 'UPDATE enquiries SET productName = NULL',
        'ck_enquiries_quantity' => 'UPDATE enquiries SET quantity = 0',
        'ck_pi_cost' => 'UPDATE purchase_items SET costPricePaise = -1',
    ];

    private Db $db;
    /** @var array<string, string> table => id of its row */
    private array $ids = [];

    protected function tearDown(): void
    {
        $this->db->run('ROLLBACK');
    }

    #[DataProvider('badChanges')]
    public function testRefuses(string $rule, string $sql): void
    {
        $this->addRows(TestDatabase::app());
        $this->assertRefused($sql, $rule);
    }

    /** @return iterable<string, array{string, string}> */
    public static function badChanges(): iterable
    {
        foreach (self::BAD_CHANGES as $rule => $sql) {
            yield $rule => [$rule, $sql];
        }
    }

    public function testEveryRuleHasABadChangeHere(): void
    {
        $this->db = TestDatabase::app();
        $rules = $this->db->all(
            "SELECT CONSTRAINT_NAME AS name FROM information_schema.TABLE_CONSTRAINTS
             WHERE TABLE_SCHEMA = DATABASE() AND CONSTRAINT_TYPE = 'CHECK' AND CONSTRAINT_NAME LIKE 'ck\\_%'",
        );
        self::assertEqualsCanonicalizing(array_column($rules, 'name'), array_keys(self::BAD_CHANGES));
    }

    public function testAVariantMayHaveNoPricesYet(): void
    {
        $this->addRows(TestDatabase::app());
        $this->db->run('UPDATE product_variants SET mrpPaise = NULL, customerPricePaise = NULL, retailerPricePaise = NULL WHERE id = ?', [$this->ids['product_variants']]);
        self::assertNull($this->db->value('SELECT customerPricePaise FROM product_variants WHERE id = ?', [$this->ids['product_variants']]));
    }

    public function testOnlyOneActiveDocumentOfAKind(): void
    {
        $this->addRows(TestDatabase::app());
        $another = "INSERT INTO retailer_documents (id, retailerProfileId, kind, uploadId) VALUES (UUID(), '{$this->ids['retailer_profiles']}', 'PAN_CARD', '{$this->ids['uploads']}')";
        $this->db->run('INSERT INTO retailer_documents (id, retailerProfileId, kind, uploadId) VALUES (UUID(), ?, ?, ?)', [
            $this->ids['retailer_profiles'], 'PAN_CARD', $this->upload(),
        ]);
        $this->assertRefused($another, 'ux_retailer_documents_active_kind');

        $this->db->run('UPDATE retailer_documents SET supersededAt = NOW(6)');
        self::assertSame(1, $this->db->run($another)->rowCount());
    }

    public function testOnlyOneDefaultAddress(): void
    {
        $this->addRows(TestDatabase::app());
        $another = "INSERT INTO addresses (id, userId, contactName, mobile, line1, city, stateCode, pincode, isDefault)
                    SELECT UUID(), userId, contactName, mobile, line1, city, stateCode, pincode, %d FROM addresses WHERE id = '{$this->ids['addresses']}'";
        self::assertSame(1, $this->db->run(sprintf($another, 0))->rowCount());
        self::assertSame(1, $this->db->run(sprintf($another, 0))->rowCount());
        $this->assertRefused(sprintf($another, 1), 'ux_addresses_one_default');
    }

    public function testAVendorsInvoiceCountsOnlyOnce(): void
    {
        $this->addRows(TestDatabase::app());
        $again = "INSERT INTO purchases (id, purchaseNumber, vendorId, vendorInvoiceNumber, vendorInvoiceDate, createdById)
                  SELECT UUID(), 'zz-2', vendorId, vendorInvoiceNumber, vendorInvoiceDate, createdById FROM purchases WHERE id = '{$this->ids['purchases']}'";
        $this->assertRefused($again, 'ux_purchases_vendor_invoice');

        $this->db->run("UPDATE purchases SET status = 'CANCELLED' WHERE id = ?", [$this->ids['purchases']]);
        self::assertSame(1, $this->db->run($again)->rowCount());
    }

    #[DataProvider('users')]
    public function testTheActivityLogAndStockHistoryCannotBeChanged(string $user): void
    {
        $this->addRows($user === 'sv_app' ? TestDatabase::app() : TestDatabase::owner());
        foreach (['audit_logs', 'stock_movements'] as $table) {
            $this->assertRefused("UPDATE $table SET createdAt = NOW(6) WHERE id = '{$this->ids[$table]}'", "$table is append-only");
            $this->assertRefused("DELETE FROM $table WHERE id = '{$this->ids[$table]}'", "$table is append-only");
        }
    }

    /** @return array<string, array{string}> */
    public static function users(): array
    {
        return ['sv_app' => ['sv_app'], 'sv_owner' => ['sv_owner']];
    }

    public function testTheAppsUserCannotChangeTables(): void
    {
        $this->db = TestDatabase::app();
        $changes = [
            'CREATE TABLE zz_new (a INT)',
            'ALTER TABLE users ADD zz_new INT',
            'ALTER TABLE users DROP CONSTRAINT ck_users_mobile',
            'CREATE INDEX zz_new ON users (name)',
            'DROP TABLE rate_limits',
            'TRUNCATE TABLE audit_logs',
            'RENAME TABLE rate_limits TO zz_new',
            'DROP TRIGGER tr_audit_logs_no_update',
            "CREATE TRIGGER zz_new BEFORE INSERT ON users FOR EACH ROW SET NEW.name = 'x'",
        ];
        foreach ($changes as $sql) {
            $this->assertRefused($sql, 'denied');
        }
    }

    private function assertRefused(string $sql, string $reason): void
    {
        try {
            $this->db->run($sql);
        } catch (\PDOException $error) {
            self::assertStringContainsString($reason, $error->getMessage(), $sql);

            return;
        }
        self::fail("Not refused: $sql");
    }

    /** One correct row in every table the rules are about */
    private function addRows(Db $db): void
    {
        $this->db = $db;
        $db->run('START TRANSACTION');
        $staff = $db->value('SELECT id FROM staff LIMIT 1');
        $unique = bin2hex(random_bytes(8));

        $user = $this->add('users', ['type' => 'RETAILER', 'name' => 'Test', 'mobile' => '+919000000000', 'email' => "$unique@example.com", 'passwordHash' => 'x']);
        $this->add('retailer_profiles', [
            'userId' => $user, 'businessName' => 'Test', 'businessType' => 'OTHER', 'gstin' => '24ABCDE1234F1Z6', 'pan' => 'ABCDE1234F',
            'addressLine1' => '1 Test Road', 'city' => 'Surat', 'stateCode' => '24', 'pincode' => '394315',
        ]);
        $this->ids['uploads'] = $this->upload();
        $this->add('addresses', [
            'userId' => $user, 'contactName' => 'Test', 'mobile' => '+919000000000', 'line1' => '1 Test Road', 'city' => 'Surat',
            'stateCode' => '24', 'pincode' => '394315', 'isDefault' => true,
        ]);
        $product = $this->add('products', [
            'name' => 'Test', 'slug' => $unique, 'brandId' => $db->value('SELECT id FROM brands LIMIT 1'),
            'categoryId' => $db->value('SELECT id FROM categories LIMIT 1'), 'hsnCode' => '854449', 'gstRateBp' => 1800, 'unit' => 'PIECE',
            'searchText' => 'test',
        ]);
        $variant = $this->add('product_variants', [
            'productId' => $product, 'sku' => $unique, 'label' => 'Standard', 'options' => '{}', 'mrpPaise' => 12000, 'customerPricePaise' => 10000,
            'retailerPricePaise' => 9000, 'costPricePaise' => 7000, 'stockOnHand' => 5,
        ]);
        $this->add('enquiries', [
            'enquiryNumber' => $unique, 'kind' => 'QUOTE', 'name' => 'Test', 'mobile' => '+919000000000', 'message' => 'Test', 'productName' => 'Test', 'quantity' => 1,
        ]);
        $cart = $this->add('carts', ['userId' => $user]);
        $this->add('cart_items', ['cartId' => $cart, 'variantId' => $variant, 'quantity' => 1]);
        $order = $this->add('orders', [
            'orderNumber' => $unique, 'userId' => $user, 'buyerType' => 'RETAILER', 'status' => 'PLACED', 'paymentMethod' => 'COD',
            'subtotalPaise' => 18000, 'cgstPaise' => 1620, 'sgstPaise' => 1620, 'totalPaise' => 21240, 'taxType' => 'INTRA_STATE',
            'placeOfSupplyStateCode' => '24', 'shipName' => 'Test', 'shipMobile' => '+919000000000', 'shipLine1' => '1 Test Road',
            'shipCity' => 'Surat', 'shipStateCode' => '24', 'shipPincode' => '394315',
        ]);
        $this->add('order_items', [
            'orderId' => $order, 'variantId' => $variant, 'productName' => 'Test', 'variantLabel' => 'Standard', 'sku' => $unique,
            'hsnCode' => '854449', 'unit' => 'PIECE', 'quantity' => 2, 'unitPricePaise' => 9000, 'gstRateBp' => 1800, 'taxablePaise' => 18000,
            'cgstPaise' => 1620, 'sgstPaise' => 1620, 'totalPaise' => 21240,
        ]);
        $payment = $this->add('payments', ['orderId' => $order, 'provider' => 'MANUAL', 'amountPaise' => 21240, 'status' => 'CAPTURED']);
        $this->add('refunds', ['orderId' => $order, 'paymentId' => $payment, 'amountPaise' => 100, 'recordedById' => $staff]);
        $vendor = $this->add('vendors', ['name' => 'Test']);
        $purchase = $this->add('purchases', [
            'purchaseNumber' => 'zz-1', 'vendorId' => $vendor, 'vendorInvoiceNumber' => 'A-1', 'vendorInvoiceDate' => '2026-04-01', 'createdById' => $staff,
        ]);
        $this->add('purchase_items', [
            'purchaseId' => $purchase, 'variantId' => $variant, 'quantity' => 5, 'costPricePaise' => 7000, 'gstRateBp' => 1800,
            'taxablePaise' => 35000, 'taxPaise' => 6300, 'totalPaise' => 41300,
        ]);
        $this->add('stock_movements', ['variantId' => $variant, 'type' => 'PURCHASE_RECEIVED', 'quantityChange' => 5, 'stockAfter' => 5]);
        $this->add('audit_logs', ['actorType' => 'SYSTEM', 'action' => 'test', 'entityType' => 'test', 'entityId' => 'test']);
    }

    /** @param array<string, mixed> $row */
    private function add(string $table, array $row): string
    {
        $id = Uuid::v7();
        $this->db->insert($table, ['id' => $id] + $row);

        return $this->ids[$table] = $id;
    }

    private function upload(): string
    {
        return $this->add('uploads', [
            'purpose' => 'RETAILER_DOCUMENT', 'isPrivate' => true, 'storageKey' => 'test/' . bin2hex(random_bytes(8)), 'originalName' => 'pan.jpg',
            'mimeType' => 'image/jpeg', 'sizeBytes' => 1, 'sha256' => str_repeat('0', 64),
        ]);
    }
}
