<?php

declare(strict_types=1);

namespace Tests\Database;

use App\Config;
use App\Support\Clock;
use App\Support\Db;
use App\Support\Gst;
use App\Support\Gstin;
use DemoData;
use DemoExtras;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Tests\TestDatabase;

require_once dirname(__DIR__, 2) . '/database/demo/DemoData.php';
require_once dirname(__DIR__, 2) . '/database/demo/DemoExtras.php';

/**
 * Checks the whole demo shop, not single examples. It is made in a transaction that is taken back at the end, and its
 * files go to a temporary folder.
 */
final class DemoDataTest extends TestCase
{
    /** Each of these looks for one kind of mistake, so it must find nothing. */
    private const MISTAKES = [
        // stock
        'stock is not the sum of its movements' => '
            SELECT v.sku, v.stockOnHand, SUM(m.quantityChange) AS moved
            FROM product_variants v LEFT JOIN stock_movements m ON m.variantId = v.id
            GROUP BY v.id, v.sku, v.stockOnHand HAVING NOT (moved <=> v.stockOnHand)',
        'stockAfter is not the running total, or is below zero' => '
            SELECT * FROM (
                SELECT variantId, createdAt, stockAfter, SUM(quantityChange) OVER (PARTITION BY variantId ORDER BY createdAt, id) AS total
                FROM stock_movements
            ) m WHERE total <> stockAfter OR total < 0',
        'an order line did not move its stock' => "
            SELECT o.orderNumber, i.sku, m.* FROM orders o JOIN order_items i ON i.orderId = o.id LEFT JOIN (
                SELECT orderId, variantId, SUM(IF(type = 'ORDER_PLACED', quantityChange, 0)) AS placed,
                    SUM(IF(type = 'ORDER_CANCELLED', quantityChange, 0)) AS cancelled, SUM(IF(type = 'RETURN', quantityChange, 0)) AS returned
                FROM stock_movements GROUP BY orderId, variantId
            ) m ON m.orderId = o.id AND m.variantId = i.variantId
            WHERE NOT (m.placed <=> -i.quantity AND m.cancelled <=> IF(o.status = 'CANCELLED', i.quantity, 0) AND m.returned <=> i.returnedQuantity)",
        'a purchase line did not move its stock, or did without being received' => "
            SELECT p.purchaseNumber, i.variantId FROM purchases p JOIN purchase_items i ON i.purchaseId = p.id
            LEFT JOIN stock_movements m ON m.purchaseId = p.id AND m.variantId = i.variantId
            WHERE COALESCE(m.quantityChange, 0) <> IF(p.status = 'RECEIVED', i.quantity, 0)",
        'a movement without its cause, or at another time' => "
            SELECT m.* FROM stock_movements m
            LEFT JOIN orders o ON o.id = m.orderId LEFT JOIN order_items oi ON oi.orderId = o.id AND oi.variantId = m.variantId
            LEFT JOIN purchases p ON p.id = m.purchaseId LEFT JOIN purchase_items pi ON pi.purchaseId = p.id AND pi.variantId = m.variantId
            WHERE NOT CASE m.type
                WHEN 'ORDER_PLACED' THEN oi.id IS NOT NULL AND m.createdAt = o.createdAt
                WHEN 'ORDER_CANCELLED' THEN oi.id IS NOT NULL AND m.createdAt <=> o.cancelledAt
                WHEN 'RETURN' THEN oi.id IS NOT NULL AND COALESCE(m.createdAt > o.deliveredAt, FALSE)
                WHEN 'PURCHASE_RECEIVED' THEN pi.id IS NOT NULL AND m.createdAt <=> p.receivedAt
                ELSE m.staffId IS NOT NULL AND m.orderId IS NULL AND m.purchaseId IS NULL END",
        'a cost price that is not the last one paid' => "
            SELECT v.sku FROM product_variants v WHERE NOT (v.costPricePaise <=> (
                SELECT i.costPricePaise FROM purchase_items i JOIN purchases p ON p.id = i.purchaseId
                WHERE i.variantId = v.id AND p.status = 'RECEIVED' ORDER BY p.receivedAt DESC LIMIT 1))",
        'a purchase that does not add up' => '
            SELECT p.purchaseNumber FROM purchases p LEFT JOIN purchase_items i ON i.purchaseId = p.id
            GROUP BY p.id, p.purchaseNumber, p.subtotalPaise, p.taxPaise, p.totalPaise
            HAVING NOT (SUM(i.quantity * i.costPricePaise) <=> p.subtotalPaise AND SUM(i.taxPaise) <=> p.taxPaise
                AND SUM(i.taxablePaise + i.taxPaise) <=> p.totalPaise AND SUM(i.totalPaise) <=> p.totalPaise)',

        // orders: Gst.php is checked in testAmountsMatchGst
        'an order that does not add up' => '
            SELECT o.orderNumber FROM orders o LEFT JOIN order_items i ON i.orderId = o.id
            GROUP BY o.id, o.orderNumber, o.subtotalPaise, o.deliveryChargePaise, o.cgstPaise, o.sgstPaise, o.igstPaise, o.roundOffPaise, o.totalPaise
            HAVING NOT (SUM(i.taxablePaise) <=> o.subtotalPaise)
                OR SUM(i.totalPaise <> i.taxablePaise + i.cgstPaise + i.sgstPaise + i.igstPaise) > 0
                OR o.subtotalPaise + o.deliveryChargePaise + o.cgstPaise + o.sgstPaise + o.igstPaise + o.roundOffPaise <> o.totalPaise',
        'a price that was not the price of that day' => "
            SELECT o.orderNumber, i.sku FROM orders o JOIN order_items i ON i.orderId = o.id JOIN product_variants v ON v.id = i.variantId
            LEFT JOIN audit_logs a ON a.action = 'variant.prices_changed' AND a.entityId = v.id AND a.createdAt > o.createdAt
            WHERE NOT (i.unitPricePaise <=> CASE
                WHEN o.buyerType = 'RETAILER' AND a.id IS NULL THEN v.retailerPricePaise
                WHEN o.buyerType = 'RETAILER' THEN JSON_VALUE(a.before, '$.retailerPricePaise')
                WHEN a.id IS NULL THEN v.customerPricePaise
                ELSE JSON_VALUE(a.before, '$.customerPricePaise') END)",
        'tax for the wrong state' => "
            SELECT orderNumber FROM orders WHERE taxType <> IF(shipStateCode = '24', 'INTRA_STATE', 'INTER_STATE') OR placeOfSupplyStateCode <> shipStateCode",
        'something bought that was not on sale' => '
            SELECT o.orderNumber, i.sku FROM orders o JOIN order_items i ON i.orderId = o.id
            JOIN product_variants v ON v.id = i.variantId JOIN products p ON p.id = v.productId
            WHERE NOT COALESCE(o.createdAt > p.publishedAt, FALSE) OR COALESCE(o.createdAt > p.archivedAt, FALSE)',
        'an order before the sign-up' => '
            SELECT o.orderNumber FROM orders o JOIN users u ON u.id = o.userId WHERE o.createdAt < u.createdAt OR o.buyerType <> u.type',
        'a retailer who was not approved at that time, or without the own GSTIN' => "
            SELECT o.orderNumber FROM orders o JOIN retailer_profiles p ON p.userId = o.userId
            WHERE NOT (o.invoiceGstin <=> p.gstin AND o.invoiceBusinessName <=> p.businessName) OR NOT ('APPROVED' <=> (
                SELECT e.toStatus FROM retailer_review_events e
                WHERE e.retailerProfileId = p.id AND e.createdAt < o.createdAt ORDER BY e.createdAt DESC LIMIT 1))",
        'cash on delivery outside its area' => "
            SELECT orderNumber FROM orders WHERE paymentMethod = 'COD' AND LEFT(shipPincode, 3) NOT IN ('394', '395')",
        'delivery details missing or too early' => "
            SELECT orderNumber FROM orders
            WHERE (deliveryMethod IS NULL) <> (dispatchedAt IS NULL) OR (expectedDeliveryDate IS NULL) <> (dispatchedAt IS NULL)
                OR (ewayBillNumber IS NOT NULL) <> (dispatchedAt IS NOT NULL AND totalPaise > 5000000)
                OR (deliveryMethod = 'OWN_VEHICLE' AND vehicleNumber IS NULL)
                OR (deliveryMethod <> 'OWN_VEHICLE' AND (carrierName IS NULL OR trackingNumber IS NULL))
                OR (paymentDueBy IS NOT NULL) <> (status = 'AWAITING_PAYMENT')",

        // money
        'payments and refunds that do not match the payment status' => "
            SELECT o.orderNumber, o.status, o.paymentStatus, p.paid, r.refunded FROM orders o
            LEFT JOIN (SELECT orderId, SUM(amountPaise) AS paid FROM payments WHERE status = 'CAPTURED' GROUP BY orderId) p ON p.orderId = o.id
            LEFT JOIN (SELECT orderId, SUM(amountPaise) AS refunded FROM refunds GROUP BY orderId) r ON r.orderId = o.id
            WHERE COALESCE(p.paid, o.totalPaise) <> o.totalPaise
                OR (o.paymentMethod = 'ONLINE' AND (o.placedAt IS NULL) <> (p.paid IS NULL))
                OR NOT CASE o.paymentStatus
                    WHEN 'UNPAID' THEN p.paid IS NULL AND r.refunded IS NULL
                    WHEN 'PAID' THEN p.paid IS NOT NULL AND o.status <> 'CANCELLED' AND COALESCE(r.refunded, 0) < p.paid
                    WHEN 'REFUND_PENDING' THEN p.paid IS NOT NULL AND o.status = 'CANCELLED' AND r.refunded IS NULL
                    ELSE COALESCE(r.refunded = p.paid, FALSE) END",
        'a payment of the wrong kind' => "
            SELECT o.orderNumber, p.provider, p.status FROM payments p JOIN orders o ON o.id = p.orderId
            WHERE (p.capturedAt IS NOT NULL) <> (p.status = 'CAPTURED') OR p.amountPaise <> o.totalPaise OR NOT IF(o.paymentMethod = 'COD',
                p.provider = 'MANUAL' AND p.status = 'CAPTURED' AND p.recordedById IS NOT NULL AND COALESCE(p.capturedAt > o.deliveredAt, FALSE),
                p.provider = 'RAZORPAY' AND p.providerOrderId IS NOT NULL
                    AND (p.status <> 'CAPTURED' OR (p.providerPaymentId IS NOT NULL AND p.capturedAt <=> o.placedAt)))",
        'an invoice missing, too many, or on another day than the dispatch' => '
            SELECT o.orderNumber, i.invoiceNumber FROM orders o LEFT JOIN invoices i ON i.orderId = o.id
            WHERE (i.id IS NULL) <> (o.dispatchedAt IS NULL) OR i.createdAt <> o.dispatchedAt OR i.invoiceDate <> DATE(o.dispatchedAt + INTERVAL 330 MINUTE)',
        'invoice numbers with a gap, out of order or in the wrong year' => "
            SELECT * FROM (
                SELECT invoiceNumber, invoiceDate, financialYear, sequence, YEAR(invoiceDate - INTERVAL 3 MONTH) AS year,
                    ROW_NUMBER() OVER (PARTITION BY financialYear ORDER BY createdAt, id) AS expected
                FROM invoices
            ) i WHERE sequence <> expected OR financialYear <> CONCAT(year, '-', RIGHT(year + 1, 2))
                OR invoiceNumber <> CONCAT('SV/', RIGHT(year, 2), '-', RIGHT(year + 1, 2), '/', LPAD(expected, 5, '0'))",

        // people, products, files, messages
        'a retailer whose status, count or documents do not follow from the history' => "
            SELECT p.businessName FROM retailer_profiles p
            WHERE NOT (p.status <=> (SELECT e.toStatus FROM retailer_review_events e WHERE e.retailerProfileId = p.id ORDER BY e.createdAt DESC LIMIT 1))
                OR p.submissionCount <> (SELECT COUNT(*) FROM retailer_review_events e WHERE e.retailerProfileId = p.id AND e.toStatus = 'PENDING')
                OR p.submissionCount <> (SELECT COUNT(*) FROM retailer_documents d WHERE d.retailerProfileId = p.id AND d.kind = 'GST_CERTIFICATE')
                OR 3 <> (SELECT COUNT(*) FROM retailer_documents d WHERE d.retailerProfileId = p.id AND d.supersededAt IS NULL)",
        'a product on the website without a photo or a price' => '
            SELECT p.name FROM products p WHERE p.isPublished <> (p.publishedAt IS NOT NULL) OR (p.isPublished = 1 AND NOT (
                EXISTS (SELECT 1 FROM product_images i WHERE i.productId = p.id)
                AND EXISTS (SELECT 1 FROM product_variants v WHERE v.productId = p.id AND v.isActive = 1 AND v.customerPricePaise IS NOT NULL)))',
        'a file that nothing links to, or that the clean-up would delete' => "
            SELECT u.storageKey FROM uploads u LEFT JOIN product_images i ON i.uploadId = u.id LEFT JOIN retailer_documents d ON d.uploadId = u.id
            WHERE NOT IF(u.purpose = 'PRODUCT_IMAGE', i.id IS NOT NULL AND u.isPrivate = 0, d.id IS NOT NULL AND u.isPrivate = 1)
                OR u.status <> 'ATTACHED' OR u.expiresAt IS NOT NULL
                OR u.storageKey NOT LIKE CONCAT(LOWER(REPLACE(u.purpose, '_', '-')), DATE_FORMAT(u.createdAt, '/%Y/%m/'), u.id, '.%')",
        'a message that could still be sent' => "
            SELECT template, status FROM notifications WHERE status <> 'FAILED' OR NOT (lastError <=> 'skipped') OR sentAt IS NOT NULL",
        'messages that do not match the order' => "
            SELECT o.orderNumber, n.* FROM orders o LEFT JOIN (
                SELECT orderId, SUM(template = 'order.placed') AS placed, SUM(template = 'order.confirmed') AS confirmed, SUM(template = 'order.dispatched') AS dispatched,
                    SUM(template = 'order.delivered') AS delivered, SUM(template = 'order.cancelled') AS cancelled, SUM(template = 'payment.needs_refund') AS refund
                FROM notifications GROUP BY orderId
            ) n ON n.orderId = o.id
            WHERE COALESCE(n.placed, 0) <> 2 * (o.placedAt IS NOT NULL) OR COALESCE(n.confirmed, 0) <> 2 * (o.confirmedAt IS NOT NULL)
                OR COALESCE(n.dispatched, 0) <> 2 * (o.dispatchedAt IS NOT NULL) OR COALESCE(n.delivered, 0) <> (o.deliveredAt IS NOT NULL)
                OR COALESCE(n.cancelled, 0) <> 2 * (o.cancelledAt IS NOT NULL) OR COALESCE(n.refund, 0) <> (o.paymentStatus IN ('REFUND_PENDING', 'REFUNDED'))",
    ];

    /** backend.md §7.6 and §7.7. '' = a new order */
    private const NEXT_STEPS = [
        '' => ['AWAITING_PAYMENT', 'PLACED'],
        'AWAITING_PAYMENT' => ['PLACED', 'CANCELLED'],
        'PLACED' => ['CONFIRMED', 'CANCELLED'],
        'CONFIRMED' => ['PACKED', 'CANCELLED'],
        'PACKED' => ['DISPATCHED', 'CANCELLED'],
        'DISPATCHED' => ['OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'],
        'OUT_FOR_DELIVERY' => ['DELIVERED', 'CANCELLED'],
    ];
    private const TIMES = [
        'PLACED' => 'placedAt', 'CONFIRMED' => 'confirmedAt', 'PACKED' => 'packedAt', 'DISPATCHED' => 'dispatchedAt',
        'OUT_FOR_DELIVERY' => 'outForDeliveryAt', 'DELIVERED' => 'deliveredAt', 'CANCELLED' => 'cancelledAt',
    ];

    private static Db $db;
    private static string $folder;
    /** @var array<string, string> the tables after a first run with the same clock */
    private static array $firstRun;

    public static function setUpBeforeClass(): void
    {
        self::$db = TestDatabase::app();
        self::$folder = strtr(sys_get_temp_dir(), '\\', '/') . '/sv-demo-' . bin2hex(random_bytes(6));
        mkdir(self::$folder);
        Clock::fix((new \DateTimeImmutable('now', new \DateTimeZone('UTC')))->format('Y-m-d H:i:s.u'));
        try {
            self::$db->run('START TRANSACTION');
            self::demo()->fill();
            self::$firstRun = self::tables();
            self::$db->run('ROLLBACK');

            self::$db->run('START TRANSACTION');
            self::demo()->fill();
        } catch (\Throwable $error) {
            self::tearDownAfterClass(); // PHPUnit doesn't call it after a failure here
            throw $error;
        }
    }

    public static function tearDownAfterClass(): void
    {
        self::$db->run('ROLLBACK');
        Clock::fix(null);
        $files = new \RecursiveIteratorIterator(
            new \RecursiveDirectoryIterator(self::$folder, \FilesystemIterator::SKIP_DOTS),
            \RecursiveIteratorIterator::CHILD_FIRST,
        );
        foreach ($files as $file) {
            $file->isDir() ? rmdir($file->getPathname()) : unlink($file->getPathname());
        }
        rmdir(self::$folder);
    }

    #[DataProvider('mistakes')]
    public function testFindsNo(string $sql): void
    {
        self::assertSame([], self::$db->all($sql));
    }

    public static function mistakes(): array
    {
        return array_map(fn (string $sql): array => [$sql], self::MISTAKES);
    }

    public function testAmountsMatchGst(): void
    {
        $items = [];
        foreach (self::$db->all('SELECT * FROM order_items') as $item) {
            $items[$item['orderId']][] = $item;
        }
        $delivery = json_decode(self::$db->value("SELECT value FROM settings WHERE `key` = 'delivery'"), true, 512, JSON_THROW_ON_ERROR);
        foreach (self::$db->all('SELECT * FROM orders') as $order) {
            $lines = [];
            foreach ($items[$order['id']] as $item) {
                $lines[] = $line = Gst::line($item['unitPricePaise'], $item['quantity'], $item['gstRateBp'], $order['taxType']);
                self::assertSame($line, array_intersect_key($item, $line), $order['orderNumber']);
            }
            $isFree = $order['subtotalPaise'] >= $delivery['freeAboveTaxablePaise'];
            $totals = Gst::totals($lines, $isFree ? 0 : $delivery['flatChargePaise'], $delivery['gstRateBp'], $order['taxType'], true);
            self::assertEquals($totals, array_intersect_key($order, $totals), $order['orderNumber']);
        }
    }

    public function testEventsLeadToTheStatus(): void
    {
        $events = [];
        foreach (self::$db->all("SELECT * FROM order_events WHERE kind = 'STATUS_CHANGE' ORDER BY createdAt, id") as $event) {
            $events[$event['orderId']][] = $event;
        }
        foreach (self::$db->all('SELECT * FROM orders') as $order) {
            $number = $order['orderNumber'];
            $times = array_fill_keys(self::TIMES, null);
            $status = null;
            foreach ($events[$order['id']] as $event) {
                $to = $event['toStatus'];
                self::assertSame($status, $event['fromStatus'], $number);
                self::assertContains($to, self::NEXT_STEPS[$status ?? ''], "$number: $status to $to");
                self::assertSame(match (true) {
                    $status === null => 'USER',
                    $to === 'CANCELLED' => $order['cancelledBy'],
                    $status === 'AWAITING_PAYMENT' => 'SYSTEM',
                    default => 'STAFF',
                }, $event['actorType'], "$number: who made it $to");
                self::assertSame([$event['actorType'] === 'STAFF', $event['actorType'] === 'USER'], [$event['staffId'] !== null, $event['userId'] !== null], $number);
                if ($event['actorType'] === 'USER' && $to === 'CANCELLED') {
                    self::assertContains($status, ['PLACED', 'CONFIRMED'], "$number: the buyer cancelled too late");
                }
                if ($to !== 'AWAITING_PAYMENT') {
                    $times[self::TIMES[$to]] = $event['createdAt'];
                }
                $status = $to;
            }
            self::assertSame($order['status'], $status, $number);
            self::assertSame($order['paymentMethod'] === 'COD' ? 'PLACED' : 'AWAITING_PAYMENT', $events[$order['id']][0]['toStatus'], $number);
            self::assertSame($order['createdAt'], $events[$order['id']][0]['createdAt'], $number);
            self::assertEquals($times, array_intersect_key($order, $times), $number);
        }
    }

    /** Payments, refunds, returns and the activity log: one line for each thing that happened. */
    public function testLogsMatchWhatHappened(): void
    {
        $count = fn (string $from): int => self::$db->value("SELECT COUNT(*) FROM $from");
        $changes = array_column(self::$db->all('SELECT toStatus, COUNT(*) AS n FROM retailer_review_events GROUP BY toStatus'), 'n', 'toStatus');
        $isManual = "payments WHERE provider = 'MANUAL'";
        self::assertEquals([
            'order.cancelled_by_staff' => $count("orders WHERE cancelledBy = 'STAFF'"),
            'order.payment_recorded' => $count($isManual),
            'order.refund_recorded' => $count('refunds'),
            'product.archived' => $count('products WHERE archivedAt IS NOT NULL'),
            'product.created' => $count('products'),
            'product.published' => $count('products WHERE publishedAt IS NOT NULL'),
            'purchase.cancelled' => $count("purchases WHERE status = 'CANCELLED'"),
            'purchase.received' => $count("purchases WHERE status = 'RECEIVED'"),
            'retailer.approved' => $changes['APPROVED'],
            'retailer.rejected' => $changes['REJECTED'],
            'retailer.suspended' => $changes['SUSPENDED'],
            'settings.updated' => 5,
            'staff.created' => 5,
            'staff.login' => 5,
            'stock.adjusted' => $count("stock_movements WHERE type = 'ADJUSTMENT'"),
            'variant.prices_changed' => $count('product_variants WHERE version > 1'),
        ], array_column(self::$db->all('SELECT action, COUNT(*) AS n FROM audit_logs GROUP BY action'), 'n', 'action'));

        self::assertEquals([
            'NOTE' => 1,
            'PAYMENT' => $count($isManual),
            'REFUND' => $count('refunds'),
            'RETURN' => $count("stock_movements WHERE type = 'RETURN'"),
        ], array_column(self::$db->all("SELECT kind, COUNT(*) AS n FROM order_events WHERE kind <> 'STATUS_CHANGE' GROUP BY kind"), 'n', 'kind'));
        self::assertEquals(
            ['retailer.approved' => 2 * $changes['APPROVED'], 'retailer.rejected' => 2 * $changes['REJECTED'], 'retailer.submitted' => $changes['PENDING']],
            array_column(self::$db->all('SELECT template, COUNT(*) AS n FROM notifications WHERE orderId IS NULL GROUP BY template'), 'n', 'template'),
        );
    }

    public function testNumbersContinueAfterTheLastOne(): void
    {
        $next = [
            'ORDER' => 1 + (int) substr((string) self::$db->value('SELECT MAX(orderNumber) FROM orders'), 3),
            'PURCHASE' => 1 + (int) substr((string) self::$db->value('SELECT MAX(purchaseNumber) FROM purchases'), 4),
            'ENQUIRY' => 1,
            'INVOICE:' . Clock::financialYear(Clock::now()) => 1, // when nothing was sent yet in a new year
        ];
        foreach (self::$db->all('SELECT financialYear, MAX(sequence) AS last FROM invoices GROUP BY financialYear') as ['financialYear' => $year, 'last' => $last]) {
            $next["INVOICE:$year"] = 1 + $last;
        }
        self::assertEquals($next, array_column(self::$db->all('SELECT `key`, nextValue FROM document_sequences'), 'nextValue', 'key'));
        self::assertSame(self::$db->value('SELECT COUNT(*) FROM orders'), $next['ORDER'] - 1);
        self::assertSame(self::$db->value('SELECT COUNT(*) FROM purchases'), $next['PURCHASE'] - 1);
    }

    /** What the dashboard and the lists should have to show (crm-style.md §8.1). */
    public function testHasSomethingOfEverything(): void
    {
        $counts = fn (string $what, string $from): array => array_column(
            self::$db->all("SELECT $what AS name, COUNT(*) AS n FROM $from GROUP BY $what"),
            'n',
            'name',
        );
        // how many days ago that was, in India
        $today = Clock::toIst(Clock::now())->format('Y-m-d');
        $day = fn (string $column): string => "DATEDIFF('$today', DATE($column + INTERVAL 330 MINUTE))";

        $statuses = $counts('status', 'orders');
        self::assertEqualsCanonicalizing(['AWAITING_PAYMENT', ...array_keys(self::TIMES)], array_keys($statuses));
        self::assertEqualsWithDelta(300, array_sum($statuses), 25);
        self::assertGreaterThan(0, $counts('paymentStatus', 'orders')['REFUND_PENDING']);
        self::assertSame(1, $statuses['AWAITING_PAYMENT']);
        self::assertSame(5, $counts($day('createdAt'), 'orders')[0]);
        self::assertSame(3, max(array_keys($counts($day('packedAt'), "orders WHERE status = 'PACKED'"))));
        self::assertSame(1, self::$db->value("SELECT COUNT(*) FROM orders WHERE status = 'CANCELLED' AND outForDeliveryAt IS NOT NULL"));
        // more in the second half of the year, and fewer on Sundays (6) than on any weekday
        $halves = $counts("{$day('createdAt')} > 180", 'orders');
        self::assertGreaterThan(1.3 * $halves[1], $halves[0]);
        $weekdays = $counts('WEEKDAY(createdAt + INTERVAL 330 MINUTE)', 'orders');
        self::assertGreaterThan($weekdays[6], min($weekdays[0], $weekdays[1], $weekdays[2], $weekdays[3], $weekdays[4]));

        self::assertEquals(['RECEIVED' => 13, 'DRAFT' => 1, 'CANCELLED' => 1], $counts('status', 'purchases'));
        self::assertEquals(['CUSTOMER' => 8, 'RETAILER' => 9], $counts('type', 'users'));
        self::assertEquals(['APPROVED' => 4, 'PENDING' => 3, 'REJECTED' => 1, 'SUSPENDED' => 1], $counts('status', 'retailer_profiles'));
        self::assertEqualsCanonicalizing([0, 1, 4], array_keys($counts($day('submittedAt'), "retailer_profiles WHERE status = 'PENDING'")));
        self::assertEquals([0 => 4, 1 => 26], $counts('isPublished AND archivedAt IS NULL', 'products'));
        self::assertEquals(['low' => 6, 'out' => 2], $counts("IF(stockOnHand = 0, 'out', 'low')", 'product_variants WHERE stockOnHand <= lowStockLevel'));
        self::assertEquals(
            ['Owner' => 1, 'Manager' => 1, 'Sales / Orders' => 1, 'Store / Inventory' => 1, 'Accounts' => 1],
            $counts('r.name', "staff s JOIN roles r ON r.id = s.roleId WHERE s.email LIKE 'demo.%@example.com'"),
        );
    }

    public function testEveryGstinIsValid(): void
    {
        $gstins = self::$db->all('
            SELECT gstin, pan, stateCode FROM retailer_profiles UNION ALL SELECT gstin, NULL, stateCode FROM vendors
            UNION ALL SELECT invoiceGstin, NULL, shipStateCode FROM orders WHERE invoiceGstin IS NOT NULL');
        $company = json_decode(self::$db->value("SELECT value FROM settings WHERE `key` = 'company'"), true, 512, JSON_THROW_ON_ERROR);
        foreach ([$company, ...$gstins] as ['gstin' => $gstin, 'pan' => $pan, 'stateCode' => $state]) {
            self::assertTrue(Gstin::isValid($gstin), $gstin);
            self::assertSame($state, substr($gstin, 0, 2), $gstin);
            self::assertStringStartsWith('DEMO', Gstin::pan($gstin));
            self::assertContains($pan, [null, Gstin::pan($gstin)]);
        }
    }

    public function testEveryFileIsThere(): void
    {
        $expected = 0;
        foreach (self::$db->all('SELECT * FROM uploads') as $upload) {
            $path = self::$folder . ($upload['isPrivate'] ? '/storage/private/' : '/media/') . $upload['storageKey'];
            $files = $upload['purpose'] === 'PRODUCT_IMAGE'
                ? array_map(fn (int $width): string => str_replace('.webp', "-$width.webp", $path), [320, 640, 960, 1600])
                : [$path];
            foreach ($files as $file) {
                self::assertSame($upload['mimeType'], mime_content_type($file), $file);
            }
            $last = end($files); // the row describes the largest
            self::assertSame([$upload['sizeBytes'], $upload['sha256']], [filesize($last), hash_file('sha256', $last)]);
            [$width, $height] = getimagesize($last) ?: [null, null];
            self::assertSame([$upload['width'], $upload['height']], [$width, $height]);
            $expected += count($files);
        }
        $all = new \RecursiveIteratorIterator(new \RecursiveDirectoryIterator(self::$folder, \FilesystemIterator::SKIP_DOTS));
        self::assertSame($expected, iterator_count($all));
    }

    /** A photo whose name is no product's slug would be left out without a word. */
    public function testEveryRealPhotoIsUsed(): void
    {
        foreach (glob(dirname(__DIR__, 2) . '/database/demo/photos/*') as $photo) {
            $width = self::$db->value('SELECT u.width FROM uploads u JOIN product_images i ON i.uploadId = u.id JOIN products p ON p.id = i.productId WHERE p.slug = ?', [basename($photo, '.webp')]);
            self::assertSame(getimagesize($photo)[0], $width, $photo);
        }
    }

    public function testNothingIsStillToCome(): void
    {
        $columns = self::$db->all("
            SELECT TABLE_NAME AS name, COLUMN_NAME AS col FROM information_schema.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE() AND DATA_TYPE = 'datetime' AND COLUMN_NAME <> 'paymentDueBy'");
        self::assertGreaterThan(50, count($columns));
        $now = (new \DateTimeImmutable())->setTimezone(new \DateTimeZone('UTC'));
        foreach ($columns as ['name' => $table, 'col' => $column]) {
            self::assertSame(0, self::$db->value("SELECT COUNT(*) FROM `$table` WHERE `$column` > ?", [$now]), "$table.$column");
        }
    }

    public function testTheSameDayGivesTheSameShop(): void
    {
        self::assertSame(self::$firstRun, self::tables());
    }

    public function testAnotherRunChangesNothing(): void
    {
        $before = self::tables();

        self::assertNull(self::demo()->fill());
        self::assertSame($before, self::tables());
    }

    public function testExtrasFillTheEmptyTablesOnceAndAreAllOver(): void
    {
        self::$db->run('SAVEPOINT before_extras');
        try {
            $added = (new DemoExtras(self::$db))->fill();
            self::assertCount(8, $added);
            self::assertGreaterThan(0, min($added));
            $this->testNothingIsStillToCome(); // so every login, code and key has expired
            self::assertSame(0, self::$db->value('SELECT COUNT(*) FROM payment_webhook_events WHERE processedAt IS NULL'));
            self::assertSame(0, self::$db->value('SELECT COUNT(*) FROM cart_items WHERE seenUnitPricePaise IS NULL'));

            $before = self::tables();
            self::assertSame([], (new DemoExtras(self::$db))->fill());
            self::assertSame($before, self::tables());
        } finally {
            self::$db->run('ROLLBACK TO SAVEPOINT before_extras');
        }
    }

    public function testStaysOutOfTheRealShop(): void
    {
        $this->expectExceptionMessage('APP_ENV is production');
        self::demo('production')->fill();
    }

    public function testStaysOutOfAShopWithItsOwnProducts(): void
    {
        self::$db->run('SAVEPOINT before_change');
        self::$db->run("UPDATE staff SET email = 'somebody@example.com' WHERE email = 'demo.owner@example.com'");
        try {
            $this->expectExceptionMessage('This shop has products of its own');
            self::demo()->fill();
        } finally {
            self::$db->run('ROLLBACK TO SAVEPOINT before_change');
        }
    }

    private static function demo(string $environment = 'local'): DemoData
    {
        return new DemoData(self::$db, new Config([
            ...require dirname(__DIR__, 2) . '/config.php',
            'APP_ENV' => $environment,
            'APP_ORIGIN' => 'https://store.example',
            'MEDIA_DIR' => self::$folder . '/media',
            'STORAGE_DIR' => self::$folder . '/storage',
        ]));
    }

    /**
     * How many rows each table has, and a checksum of what is in them.
     *
     * @return array<string, string>
     */
    private static function tables(): array
    {
        $tables = [];
        foreach (array_column(self::$db->all('SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()'), 'name') as $table) {
            $rows = [];
            foreach (self::$db->all("SELECT * FROM `$table`") as $row) {
                // a password never gives the same hash twice, and the database itself sets the time of some updates
                unset($row['passwordHash'], $row['updatedAt']);
                $rows[] = json_encode($row, JSON_THROW_ON_ERROR);
            }
            sort($rows);
            $tables[$table] = count($rows) . ' rows, ' . md5(implode("\n", $rows));
        }
        ksort($tables);

        return $tables;
    }
}
