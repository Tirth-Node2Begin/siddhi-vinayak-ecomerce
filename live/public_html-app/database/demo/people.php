<?php

declare(strict_types=1);

// Demo staff, buyers and vendors. Nobody here exists: every PAN starts with DEMO, whose fourth letter no real PAN has,
// and all email addresses are at example.com. The GSTINs have a correct check digit.
//
// Times are "days ago" and the clock in India: '4 18:20' is four days ago at 18:20.

return [
    // email: demo.<key>@example.com
    'staff' => [
        'owner' => ['Kiran Demo', 'Owner', '+919000000001'],
        'manager' => ['Meera Demo', 'Manager', '+919000000002'],
        'sales' => ['Arjun Demo', 'Sales / Orders', '+919000000003'],
        'store' => ['Nisha Demo', 'Store / Inventory', '+919000000004'],
        'accounts' => ['Rohan Demo', 'Accounts', '+919000000005'],
    ],

    // email: <key>.sample@example.com. An address: label, line 1, line 2, city, state, pincode
    'customers' => [
        'asha' => [
            'name' => 'Asha Sample', 'mobile' => '+919000000101', 'since' => '372 18:20',
            'addresses' => [
                ['Home', '12 Sample Society', 'Adajan', 'Surat', '24', '395009'],
                ['Workshop', 'Shed 4, Demo Estate', null, 'Palsana', '24', '394315'],
            ],
        ],
        'bhavesh' => [
            'name' => 'Bhavesh Sample', 'mobile' => '+919000000102', 'since' => '371 11:05',
            'addresses' => [['Shop', '8 Example Market', 'Station Road', 'Bardoli', '24', '394601']],
        ],
        'chetna' => [
            'name' => 'Chetna Sample', 'mobile' => '+919000000103', 'since' => '369 20:40',
            'addresses' => [['Home', '21 Sample Park', 'Alkapuri', 'Vadodara', '24', '390007']],
        ],
        'dinesh' => [
            'name' => 'Dinesh Sample', 'mobile' => '+919000000104', 'since' => '367 09:30',
            'gstin' => '24DEMOC1001C1ZJ', 'business' => 'Sample Textiles',
            'addresses' => [['Factory', 'Plot 77, Example Industrial Area', 'Udhna', 'Surat', '24', '394210']],
        ],
        'esha' => [
            'name' => 'Esha Sample', 'mobile' => '+919000000105', 'since' => '301 21:15',
            'addresses' => [['Home', '5 Demo Heights', 'Dadar West', 'Mumbai', '27', '400028']],
        ],
        'farhan' => [
            'name' => 'Farhan Sample', 'mobile' => '+919000000106', 'since' => '236 13:50',
            'addresses' => [['Office', '302 Example Plaza', 'Navrangpura', 'Ahmedabad', '24', '380009']],
        ],
        'gita' => [
            'name' => 'Gita Sample', 'mobile' => '+919000000107', 'since' => '148 19:10',
            'addresses' => [['Home', '9 Sample Nagar', null, 'Indore', '23', '452001']],
        ],
        'harsh' => [
            'name' => 'Harsh Sample', 'mobile' => '+919000000108', 'since' => '63 10:25',
            'addresses' => [['Home', '40 Demo Row House', null, 'Navsari', '24', '396445']],
        ],
    ],

    // email: <key>.demo@example.com. History: status, when, reason. A second PENDING replaces the GST certificate.
    'retailers' => [
        'jignesh' => [
            'name' => 'Jignesh Demo', 'mobile' => '+919000000201', 'business' => 'Demo Electricals', 'type' => 'RETAIL_SHOP',
            'gstin' => '24DEMOA1001A1ZP', 'address' => ['Shop', '3 Demo Bazaar', 'Ring Road', 'Surat', '24', '395002'],
            'history' => [['PENDING', '372 12:10'], ['APPROVED', '371 10:30']],
        ],
        'kavita' => [
            'name' => 'Kavita Demo', 'mobile' => '+919000000202', 'business' => 'Sample Power Contractors', 'type' => 'ELECTRICAL_CONTRACTOR',
            'gstin' => '24DEMOB1002B1ZL', 'address' => ['Office', '14 Sample Chambers', 'Satellite', 'Ahmedabad', '24', '380015'],
            'history' => [['PENDING', '370 16:45'], ['APPROVED', '368 11:20']],
        ],
        'omkar' => [
            'name' => 'Omkar Demo', 'mobile' => '+919000000205', 'business' => 'Demo Lights Agency', 'type' => 'RETAIL_SHOP',
            'gstin' => '24DEMOF1005F1Z6', 'address' => ['Shop', '6 Example Complex', null, 'Bharuch', '24', '392001'],
            'history' => [['PENDING', '333 17:30'], ['APPROVED', '331 12:00'], ['SUSPENDED', '74 15:10', 'GST registration was cancelled']],
        ],
        'mahesh' => [
            'name' => 'Mahesh Demo', 'mobile' => '+919000000203', 'business' => 'Demo Panel Works', 'type' => 'PANEL_BUILDER',
            'gstin' => '24DEMOD1003D1ZE', 'address' => ['Factory', 'Shed 11, Sample GIDC', null, 'Vapi', '24', '396195'],
            'history' => [
                ['PENDING', '246 12:10'], ['REJECTED', '244 11:05', 'GST certificate is not clear'],
                ['PENDING', '243 19:30'], ['APPROVED', '241 10:45'],
            ],
        ],
        'nilam' => [
            'name' => 'Nilam Demo', 'mobile' => '+919000000204', 'business' => 'Sample Electric Mart', 'type' => 'RETAIL_SHOP',
            'gstin' => '27DEMOE1004E1Z4', 'address' => ['Shop', '18 Demo Main Road', 'Panchavati', 'Nashik', '27', '422003'],
            'history' => [['PENDING', '132 14:20'], ['APPROVED', '131 16:15']],
        ],
        'pooja' => [
            'name' => 'Pooja Demo', 'mobile' => '+919000000206', 'business' => 'Sample Cable Corner', 'type' => 'RETAIL_SHOP',
            'gstin' => '24DEMOG1006G1Z2', 'address' => ['Shop', '2 Example Arcade', null, 'Valsad', '24', '396001'],
            'history' => [['PENDING', '13 18:05'], ['REJECTED', '12 12:30', 'Shop photo is not clear']],
        ],
        'ravi' => [
            'name' => 'Ravi Demo', 'mobile' => '+919000000207', 'business' => 'Demo Switch House', 'type' => 'OTHER',
            'gstin' => '24DEMOH1007H1ZY', 'address' => ['Shop', '27 Sample Street', 'Varachha', 'Surat', '24', '395006'],
            'history' => [['PENDING', '4 15:35']],
        ],
        'sonal' => [
            'name' => 'Sonal Demo', 'mobile' => '+919000000208', 'business' => 'Sample Fan Centre', 'type' => 'RETAIL_SHOP',
            'gstin' => '24DEMOJ1008J1ZQ', 'address' => ['Shop', '11 Demo Chowk', null, 'Rajkot', '24', '360001'],
            'history' => [['PENDING', '1 17:50']],
        ],
        'tushar' => [
            'name' => 'Tushar Demo', 'mobile' => '+919000000209', 'business' => 'Demo Solar Store', 'type' => 'ELECTRICAL_CONTRACTOR',
            'gstin' => '27DEMOK1009K1ZG', 'address' => ['Office', '501 Example Tower', null, 'Thane', '27', '400601'],
            'history' => [['PENDING', '0 07:30']],
        ],
    ],

    // Name, contact person, mobile, email, GSTIN, address, city, state, pincode, notes
    'vendors' => [
        'cables' => ['Demo Cable Distributors', 'Umesh Demo', '+919000000301', 'cables@example.com', '24DEMOV2001V1ZV', '61 Sample Trade Centre', 'Surat', '24', '395002', 'Delivers on Tuesday and Friday.'],
        'lights' => ['Sample Lighting Agency', 'Varsha Demo', '+919000000302', 'lights@example.com', '27DEMOV2002V1ZO', '7 Demo Lamington Lane', 'Mumbai', '27', '400007', null],
        'fans' => ['Demo Fan and Blower Company', 'Wasim Demo', '+919000000303', 'fans@example.com', '24DEMOV2003V1ZT', '19 Example Estate', 'Ahmedabad', '24', '380023', null],
        'switchgear' => ['Sample Switchgear Supplies', 'Yamini Demo', '+919000000304', 'switchgear@example.com', '24DEMOV2004V1ZS', '4 Demo Electric Market', 'Vadodara', '24', '390001', 'Payment within 30 days.'],
        'drives' => ['Demo Motors and Drives', 'Zubin Demo', '+919000000305', 'drives@example.com', '29DEMOV2005V1ZH', '88 Sample Industrial Suburb', 'Bengaluru', '29', '560022', null],
        'fabrication' => ['Sample Sheet Metal Works', 'Jaya Demo', '+919000000306', 'fabrication@example.com', '24DEMOV2006V1ZQ', 'Shed 2, Demo GIDC', 'Palsana', '24', '394315', 'Makes our own coolers and panels.'],
    ],
];
