<?php

declare(strict_types=1);

// What happened in the demo shop, apart from the older orders, which DemoData makes up by itself.
//
// Times are "days ago" and the clock in India: '4 18:20' is four days ago at 18:20. Today's are before 09:00, so that
// they are in the past when the script runs in the morning.

return [
    // Settings that are still empty are filled in; what staff have set already stays. When, setting, new values.
    'settings' => [
        ['372 09:30', 'company', [
            'gstin' => '24DEMOS0001S1Z8',
            'pan' => 'DEMOS0001S',
            'bank' => ['name' => 'Demo Bank', 'accountNumber' => '000000000001', 'ifsc' => 'DEMO0000001', 'branch' => 'Palsana'],
        ]],
        ['372 09:35', 'delivery', ['flatChargePaise' => 150_00, 'freeAboveTaxablePaise' => 5000_00]],
        ['372 09:40', 'payments', ['codEnabled' => true]],
        ['372 09:45', 'notifications', ['staffAlertEmails' => ['alerts@example.com']]],
        // the demo mobile numbers are made up, but somebody may own them; so no SMS from here on
        ['0 08:59', 'notifications', ['smsEnabled' => false]],
    ],

    // 'invoice' is the vendor's number. What a received purchase brought follows from what was sold after it.
    'purchases' => [
        ['vendor' => 'cables', 'created' => '369 11:10', 'received' => '368 15:30', 'invoice' => 'DCD/1187'],
        ['vendor' => 'lights', 'created' => '369 12:05', 'received' => '368 16:20', 'invoice' => 'SLA-2204'],
        ['vendor' => 'fans', 'created' => '368 10:30', 'received' => '367 12:45', 'invoice' => 'F-0911'],
        ['vendor' => 'switchgear', 'created' => '368 11:20', 'received' => '367 15:10', 'invoice' => 'SSS/25/318'],
        ['vendor' => 'drives', 'created' => '367 10:15', 'received' => '366 11:40', 'invoice' => 'DMD-771'],
        ['vendor' => 'fabrication', 'created' => '367 12:20', 'received' => '366 16:30', 'invoice' => 'JW-140'],
        ['vendor' => 'cables', 'created' => '213 10:40', 'received' => '212 16:05', 'invoice' => 'DCD/1533'],
        ['vendor' => 'fans', 'created' => '180 12:00', 'received' => '179 15:25', 'invoice' => 'F-1127'],
        ['vendor' => 'fabrication', 'created' => '149 11:30', 'received' => '148 17:15', 'invoice' => 'JW-203'],
        ['vendor' => 'lights', 'created' => '116 10:20', 'received' => '115 13:35', 'invoice' => 'SLA-2610'],
        [ // entered twice, so this one was cancelled
            'vendor' => 'switchgear', 'created' => '17 10:05', 'cancelled' => '17 10:20', 'invoice' => 'SSS/26/207',
            'items' => ['SCH-C16-1P' => 200, 'SEC-EM-60' => 10], 'notes' => 'Entered with wrong quantities',
        ],
        ['vendor' => 'switchgear', 'created' => '17 10:30', 'received' => '16 14:20', 'invoice' => 'SSS/26/207'],
        ['vendor' => 'cables', 'created' => '13 11:45', 'received' => '12 16:50', 'invoice' => 'DCD/1904'],
        ['vendor' => 'lights', 'created' => '10 12:15', 'received' => '9 15:40', 'invoice' => 'SLA-2873'],
        [ // a draft: what has run low, still on its way
            'vendor' => 'lights', 'created' => '1 12:40', 'invoice' => 'SLA-2951',
            'items' => ['CRO-MWS-8' => 60, 'PHI-SL-120' => 20, 'CRO-FL-150' => 25], 'notes' => 'Arrives by truck this week',
        ],
    ],

    // SKU, change, reason, note, when, who
    'adjustments' => [
        ['PHI-SL-90', -2, 'DAMAGED', 'Glass broken while unloading', '203 17:20', 'store'],
        ['FIN-FR-25-RED', -3, 'COUNT_CORRECTION', 'Stock count: 3 coils fewer than in the system', '120 18:00', 'store'],
        ['SCH-C32-1P', 4, 'COUNT_CORRECTION', 'Stock count: 4 more than in the system', '120 18:10', 'store'],
        ['CRS100-57', -1, 'SAMPLE', 'Given to a builder for a site trial', '75 12:30', 'manager'],
        ['SV-COOL-100', -1, 'OTHER', 'Kept for our own workshop', '45 11:00', 'manager'],
    ],

    // SKU, when, who, and the prices before: MRP and customer price with GST, retailer price without
    'priceChanges' => [
        ['FIN-FR-15-RED', '150 11:20', 'manager', 2290_00, 1799_00, 1340_00],
        ['FIN-FR-15-BLK', '150 11:21', 'manager', 2290_00, 1799_00, 1340_00],
        ['FIN-FR-25-RED', '150 11:23', 'manager', 3640_00, 2849_00, 2130_00],
        ['FIN-FR-40-RED', '150 11:24', 'manager', 5440_00, 4199_00, 3150_00],
        ['CRF60-57', '95 12:10', 'owner', 3290_00, 2590_00, 1890_00],
        ['CRF60-30', '95 12:11', 'owner', 3290_00, 2590_00, 1890_00],
        ['ALM-PAC-600', '40 16:30', 'manager', 11990_00, 9450_00, 7150_00],
    ],

    // The last two weeks, newest first. An online order without PLACED isn't paid yet; a cash order is placed at once.
    // 'cancelled' is who, when, why; 'returned' is when, what, why; 'paid' is when the cash was recorded; 'failed' is
    // when a first try to pay failed; 'address' is the place in the buyer's list of addresses (0 when left out).
    'orders' => [
        // today
        ['buyer' => 'esha', 'pay' => 'upi', 'items' => ['CRS70-57' => 2], 'created' => '0 08:52'], // waits for the payment
        [
            'buyer' => 'kavita', 'pay' => 'netbanking', 'items' => ['POL-AR-35' => 150, '3M-JK-35' => 4, 'SCH-C63-4P' => 10],
            'created' => '0 08:31', 'steps' => ['PLACED' => '0 08:36'], 'note' => 'Site is closed on Sunday.',
        ],
        ['buyer' => 'bhavesh', 'pay' => 'COD', 'items' => ['FIN-FR-15-RED' => 2, 'SCH-C16-1P' => 6], 'created' => '0 07:48'],
        [
            'buyer' => 'asha', 'pay' => 'upi', 'items' => ['CRF60-57' => 2],
            'created' => '0 07:05', 'steps' => ['PLACED' => '0 07:07', 'CONFIRMED' => '0 08:45'],
        ],
        [ // paid, then cancelled: the refund is still to be made
            'buyer' => 'farhan', 'pay' => 'card', 'items' => ['ALM-WAC-450' => 1],
            'created' => '0 06:20', 'steps' => ['PLACED' => '0 06:23'], 'cancelled' => ['USER', '0 06:55', 'Ordered by mistake'],
        ],
        // yesterday
        [
            'buyer' => 'jignesh', 'pay' => 'netbanking', 'items' => ['FIN-FR-15-BLK' => 15, 'FIN-FR-25-RED' => 10, 'POL-HF-15-RED' => 5],
            'created' => '1 19:40', 'steps' => ['PLACED' => '1 19:44'],
        ],
        [
            'buyer' => 'chetna', 'pay' => 'upi', 'items' => ['SV-COOL-100' => 1],
            'created' => '1 15:10', 'steps' => ['PLACED' => '1 15:12', 'CONFIRMED' => '1 16:05'], 'note' => 'Please call before delivery.',
        ],
        [
            'buyer' => 'mahesh', 'pay' => 'netbanking', 'items' => ['SCH-C32-3P' => 20, 'FIN-PW-10-GRY' => 8, 'SV-DB-8' => 2],
            'created' => '1 11:30', 'steps' => ['PLACED' => '1 11:35', 'CONFIRMED' => '1 12:15', 'PACKED' => '1 17:20'],
        ],
        // 2 to 4 days ago
        [
            'buyer' => 'gita', 'pay' => 'card', 'items' => ['ALM-PAC-600' => 1],
            'created' => '2 17:25', 'steps' => ['PLACED' => '2 17:28', 'CONFIRMED' => '1 10:20'],
        ],
        [
            'buyer' => 'dinesh', 'pay' => 'COD', 'items' => ['PHI-SL-90' => 2, 'FIN-FR-40-RED' => 1],
            'created' => '2 10:40', 'steps' => ['CONFIRMED' => '2 12:30', 'PACKED' => '1 11:10', 'DISPATCHED' => '0 08:20'],
        ],
        [
            'buyer' => 'nilam', 'pay' => 'netbanking', 'items' => ['CRS100-57' => 15, 'CRO-FL-100' => 10],
            'created' => '3 12:05', 'steps' => ['PLACED' => '3 12:11', 'CONFIRMED' => '3 14:00', 'PACKED' => '2 12:40', 'DISPATCHED' => '2 18:05'],
        ],
        [ // packed three days ago and still here: the oldest to dispatch
            'buyer' => 'farhan', 'pay' => 'upi', 'items' => ['SV-DB-4' => 1, 'SCH-C32-1P' => 6],
            'created' => '4 09:50', 'steps' => ['PLACED' => '4 09:53', 'CONFIRMED' => '4 11:30', 'PACKED' => '3 16:40'],
            'staffNote' => ['2 10:15', 'Courier did not come. Calling another one.'],
        ],
        [
            'buyer' => 'asha', 'pay' => 'COD', 'items' => ['FIN-FR-15-RED' => 3, '3M-VT-MIX' => 1], 'address' => 1,
            'created' => '4 18:15', 'steps' => ['CONFIRMED' => '3 10:30', 'PACKED' => '3 12:00', 'DISPATCHED' => '1 10:15', 'OUT_FOR_DELIVERY' => '0 08:40'],
        ],
        // 5 to 13 days ago
        [ // delivered, the cash is still to be recorded
            'buyer' => 'bhavesh', 'pay' => 'COD', 'items' => ['ALM-EXH-300' => 1],
            'created' => '5 20:10', 'steps' => ['CONFIRMED' => '4 10:40', 'PACKED' => '4 15:30', 'DISPATCHED' => '3 11:20', 'DELIVERED' => '2 13:45'],
        ],
        [
            'buyer' => 'esha', 'pay' => 'card', 'items' => ['PHI-SL-50' => 2],
            'created' => '6 21:05', 'steps' => ['PLACED' => '6 21:07', 'CONFIRMED' => '5 10:30', 'PACKED' => '5 14:10', 'DISPATCHED' => '4 17:30'],
        ],
        [ // took the last motion sensors
            'buyer' => 'jignesh', 'pay' => 'netbanking', 'items' => ['CRO-MWS-8' => 12, 'CRF60-57' => 25],
            'created' => '6 11:15', 'steps' => ['PLACED' => '6 11:19', 'CONFIRMED' => '6 12:00', 'PACKED' => '6 16:10', 'DISPATCHED' => '5 11:00', 'DELIVERED' => '5 16:20'],
        ],
        [ // took the last 450 mm exhaust fans
            'buyer' => 'mahesh', 'pay' => 'netbanking', 'items' => ['ALM-EXH-450' => 3, 'SV-DOL-5' => 4, 'SCH-C63-4P' => 20],
            'created' => '7 10:25', 'steps' => ['PLACED' => '7 10:31', 'CONFIRMED' => '7 11:15', 'PACKED' => '6 12:30', 'DISPATCHED' => '6 17:45', 'DELIVERED' => '3 12:10'],
        ],
        [
            'buyer' => 'asha', 'pay' => 'COD', 'items' => ['ALM-PAC-750' => 1],
            'created' => '8 16:50', 'steps' => ['CONFIRMED' => '7 10:20', 'PACKED' => '7 13:00', 'DISPATCHED' => '6 10:30', 'DELIVERED' => '6 13:15'], 'paid' => '5 17:00',
        ],
        [ // cancelled by staff and refunded
            'buyer' => 'chetna', 'pay' => 'upi', 'items' => ['FIN-FX-10-3C' => 1],
            'created' => '8 13:35', 'steps' => ['PLACED' => '8 13:37', 'CONFIRMED' => '8 15:10'], 'cancelled' => ['STAFF', '7 11:20', 'Buyer asked to cancel'], 'refunded' => '6 15:10',
        ],
        [ // the first try to pay failed
            'buyer' => 'harsh', 'pay' => 'upi', 'items' => ['CRS70-40' => 4], 'failed' => '9 19:22',
            'created' => '9 19:20', 'steps' => ['PLACED' => '9 19:25', 'CONFIRMED' => '8 10:40', 'PACKED' => '8 12:15', 'DISPATCHED' => '7 16:30', 'OUT_FOR_DELIVERY' => '4 09:15', 'DELIVERED' => '4 13:05'],
        ],
        [
            'buyer' => 'jignesh', 'pay' => 'netbanking', 'items' => ['FIN-FR-15-RED' => 25, 'POL-AR-25' => 100, '3M-VT-BLK' => 20],
            'created' => '9 11:40', 'steps' => ['PLACED' => '9 11:46', 'CONFIRMED' => '9 12:30', 'PACKED' => '9 17:15', 'DISPATCHED' => '8 10:45', 'DELIVERED' => '8 14:30'],
        ],
        [
            'buyer' => 'kavita', 'pay' => 'netbanking', 'items' => ['BBL-IM-5' => 2, 'YAS-VSD-37' => 2],
            'created' => '10 12:45', 'steps' => ['PLACED' => '10 12:52', 'CONFIRMED' => '10 14:30', 'PACKED' => '9 11:00', 'DISPATCHED' => '9 17:20', 'DELIVERED' => '6 15:40'],
        ],
        [
            'buyer' => 'dinesh', 'pay' => 'COD', 'items' => ['PHI-SL-120' => 4],
            'created' => '11 11:55', 'steps' => ['CONFIRMED' => '11 13:10', 'PACKED' => '11 16:45', 'DISPATCHED' => '10 11:20', 'DELIVERED' => '10 15:30'], 'paid' => '9 12:40',
        ],
        [ // came back undelivered
            'buyer' => 'bhavesh', 'pay' => 'COD', 'items' => ['SV-COOL-150' => 1],
            'created' => '12 17:30', 'steps' => ['CONFIRMED' => '11 10:15', 'PACKED' => '11 15:00', 'DISPATCHED' => '10 11:30', 'OUT_FOR_DELIVERY' => '9 09:10'],
            'cancelled' => ['STAFF', '8 12:00', 'Came back undelivered: the buyer refused it'],
        ],
        [
            'buyer' => 'nilam', 'pay' => 'netbanking', 'items' => ['PHI-SL-50' => 15, 'CRO-FL-200' => 8, 'CRF60-30' => 10],
            'created' => '12 10:20', 'steps' => ['PLACED' => '12 10:27', 'CONFIRMED' => '12 11:45', 'PACKED' => '12 16:30', 'DISPATCHED' => '11 12:10', 'DELIVERED' => '8 15:20'],
        ],
        [ // one piece returned and paid back
            'buyer' => 'gita', 'pay' => 'upi', 'items' => ['CRO-EXH-230' => 3],
            'created' => '13 14:10', 'steps' => ['PLACED' => '13 14:13', 'CONFIRMED' => '13 15:40', 'PACKED' => '12 11:30', 'DISPATCHED' => '12 17:00', 'OUT_FOR_DELIVERY' => '9 09:30', 'DELIVERED' => '9 14:20'],
            'returned' => ['6 16:00', ['CRO-EXH-230' => 1], 'Makes a noise'], 'refunded' => '5 12:20',
        ],
    ],
];
