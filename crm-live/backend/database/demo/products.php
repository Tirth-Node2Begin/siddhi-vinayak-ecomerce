<?php

declare(strict_types=1);

// Demo products. Names, prices and specs are examples; the client's own list replaces them (info.md Q11).
//
// Days count back from today: 'added' when the product was made, 'published' when it went on the website (null = it
// didn't). 'buys' is how many pieces one order line takes: customer from, to, retailer from, to.
// A variant: option values, then MRP and customer price with GST, retailer price and cost without GST, then the stock
// it has today and its low-stock level. A stock at or below the level is exact; other stocks are rounded up a little.

$usual = ['added' => 372, 'published' => 365, 'archived' => null, 'model' => null, 'gst' => 1800, 'unit' => 'PIECE', 'photo' => true, 'featured' => false, 'options' => []];

return array_map(fn (array $product): array => $product + $usual, [

    // ---- Wires & Cables ----
    [
        'name' => 'Finolex FR House Wire', 'brand' => 'finolex', 'category' => 'wires-and-cables', 'vendor' => 'cables',
        'hsn' => '854449', 'unit' => 'COIL', 'featured' => true, 'buys' => [1, 4, 8, 25],
        'short' => 'Flame-retardant copper wire for house and shop wiring, in 90 m coils.',
        'text' => 'Single-core flexible copper wire with flame-retardant PVC insulation, for concealed and surface wiring in homes, shops and offices.',
        'specs' => ['Conductor' => 'Electrolytic grade copper', 'Insulation' => 'FR PVC', 'Voltage grade' => '1100 V', 'Standard' => 'IS 694'],
        'options' => ['Cable size', 'Colour', 'Coil length'],
        'variants' => [
            'FIN-FR-15-RED' => [['1.5 sq mm', 'Red', '90 m'], 2450_00, 1899_00, 1420_00, 1270_00, 45, 20],
            'FIN-FR-15-BLK' => [['1.5 sq mm', 'Black', '90 m'], 2450_00, 1899_00, 1420_00, 1270_00, 35, 20],
            'FIN-FR-25-RED' => [['2.5 sq mm', 'Red', '90 m'], 3890_00, 2999_00, 2250_00, 2020_00, 40, 20],
            'FIN-FR-40-RED' => [['4 sq mm', 'Red', '90 m'], 5790_00, 4449_00, 3340_00, 3010_00, 7, 20],
        ],
    ],
    [
        'name' => 'Finolex FR-LSH Panel Wire', 'brand' => 'finolex', 'category' => 'wires-and-cables', 'vendor' => 'cables',
        'hsn' => '854449', 'unit' => 'COIL', 'buys' => [1, 3, 5, 15],
        'short' => 'Low-smoke panel wire for control and switchgear wiring, in 100 m coils.',
        'text' => 'Finely stranded copper wire with low-smoke FR-LSH insulation. Bends easily in cable trays and control panels.',
        'specs' => ['Conductor' => 'Copper, class 5', 'Insulation' => 'FR-LSH PVC', 'Voltage grade' => '1100 V', 'Use' => 'Control and starter panels'],
        'options' => ['Cable size', 'Colour', 'Coil length'],
        'variants' => [
            'FIN-PW-075-GRY' => [['0.75 sq mm', 'Grey', '100 m'], 1690_00, 1290_00, 960_00, 860_00, 30, 15],
            'FIN-PW-10-GRY' => [['1 sq mm', 'Grey', '100 m'], 2050_00, 1590_00, 1180_00, 1060_00, 30, 15],
            'FIN-PW-15-GRY' => [['1.5 sq mm', 'Grey', '100 m'], 2790_00, 2150_00, 1610_00, 1450_00, 25, 10],
        ],
    ],
    [
        'name' => 'Finolex Flexible Cable, 3 Core', 'brand' => 'finolex', 'category' => 'wires-and-cables', 'vendor' => 'cables',
        'hsn' => '854449', 'unit' => 'COIL', 'buys' => [1, 2, 3, 8],
        'short' => 'Round 3-core flexible cable for machines and portable equipment, in 100 m coils.',
        'text' => 'PVC insulated and sheathed round flexible cable for machines, tools and extension boards.',
        'specs' => ['Cores' => '3', 'Conductor' => 'Flexible copper', 'Sheath' => 'PVC, black', 'Voltage grade' => '1100 V'],
        'options' => ['Cable size', 'Coil length'],
        'variants' => [
            'FIN-FX-10-3C' => [['1 sq mm', '100 m'], 6190_00, 4790_00, 3590_00, 3230_00, 20, 8],
            'FIN-FX-15-3C' => [['1.5 sq mm', '100 m'], 8450_00, 6490_00, 4880_00, 4390_00, 20, 8],
            'FIN-FX-25-3C' => [['2.5 sq mm', '100 m'], 13200_00, 10190_00, 7650_00, 6890_00, 10, 5],
        ],
    ],
    [
        'name' => 'Polycab HFFR Wire', 'brand' => 'polycab', 'category' => 'wires-and-cables', 'vendor' => 'cables',
        'hsn' => '854449', 'unit' => 'COIL', 'buys' => [1, 4, 5, 15],
        'short' => 'Halogen-free wire for hospitals, schools and offices, in 90 m coils.',
        'text' => 'Halogen-free flame-retardant insulation gives off very little smoke, which keeps escape routes visible.',
        'specs' => ['Conductor' => 'Bright annealed copper', 'Insulation' => 'HFFR', 'Voltage grade' => '1100 V'],
        'options' => ['Cable size', 'Colour', 'Coil length'],
        'variants' => [
            'POL-HF-15-RED' => [['1.5 sq mm', 'Red', '90 m'], 2690_00, 2090_00, 1570_00, 1410_00, 25, 10],
            'POL-HF-25-BLU' => [['2.5 sq mm', 'Blue', '90 m'], 4290_00, 3290_00, 2470_00, 2220_00, 25, 10],
        ],
    ],
    [
        'name' => 'Polycab Solar DC Cable', 'brand' => 'polycab', 'category' => 'wires-and-cables', 'vendor' => 'cables',
        'hsn' => '854449', 'unit' => 'METRE', 'buys' => [30, 100, 200, 500],
        'short' => 'UV-resistant DC cable for rooftop solar plants, sold by the metre.',
        'text' => 'Tinned copper DC cable for the string side of a solar plant. Withstands sun, rain and heat.',
        'specs' => ['Conductor' => 'Tinned copper', 'Voltage grade' => '1500 V DC', 'Temperature' => '-40 to 90 °C'],
        'options' => ['Cable size', 'Colour'],
        'variants' => [
            'POL-SOL-4-BLK' => [['4 sq mm', 'Black'], 92_00, 71_00, 52_00, 46_00, 900, 300],
            'POL-SOL-4-RED' => [['4 sq mm', 'Red'], 92_00, 71_00, 52_00, 46_00, 800, 300],
            'POL-SOL-6-BLK' => [['6 sq mm', 'Black'], 132_00, 99_00, 74_00, 66_00, 120, 300],
        ],
    ],
    [
        'name' => 'Polycab Armoured Cable, 3.5 Core', 'brand' => 'polycab', 'category' => 'wires-and-cables', 'vendor' => 'cables',
        'hsn' => '854449', 'unit' => 'METRE', 'buys' => [20, 60, 60, 200],
        'short' => 'Aluminium armoured power cable for underground and industrial supply, sold by the metre.',
        'text' => 'XLPE insulated aluminium cable with galvanised steel armour, for mains supply between buildings and panels.',
        'specs' => ['Cores' => '3.5', 'Conductor' => 'Aluminium', 'Insulation' => 'XLPE', 'Armour' => 'Galvanised steel strip', 'Voltage grade' => '1.1 kV'],
        'options' => ['Cable size'],
        'variants' => [
            'POL-AR-25' => [['25 sq mm'], 385_00, 295_00, 219_00, 197_00, 400, 100],
            'POL-AR-35' => [['35 sq mm'], 495_00, 379_00, 283_00, 255_00, 300, 100],
            'POL-AR-50' => [['50 sq mm'], 660_00, 509_00, 381_00, 343_00, 200, 50],
        ],
    ],
    [
        'name' => '3M Vinyl Electrical Tape, Pack of 10', 'brand' => '3m', 'category' => 'wires-and-cables', 'vendor' => 'cables',
        'hsn' => '391910', 'unit' => 'SET', 'buys' => [1, 3, 5, 20],
        'short' => 'All-weather vinyl insulation tape, ten rolls in a pack.',
        'text' => 'Stretches well and keeps its grip in heat and moisture. For insulating joints up to 600 V.',
        'specs' => ['Width' => '18 mm', 'Length' => '20 m a roll', 'Rolls' => '10'],
        'options' => ['Colour'],
        'variants' => [
            '3M-VT-BLK' => [['Black'], 990_00, 790_00, 590_00, 520_00, 60, 20],
            '3M-VT-MIX' => [['Mixed colours'], 1090_00, 849_00, 630_00, 560_00, 40, 15],
        ],
    ],
    [
        'name' => '3M Cable Jointing Kit', 'brand' => '3m', 'category' => 'wires-and-cables', 'vendor' => 'cables',
        'hsn' => '8547', 'unit' => 'SET', 'buys' => [1, 2, 2, 6],
        'short' => 'Resin joint kit for underground 1.1 kV cables.',
        'text' => 'Everything for one straight-through joint on an armoured low-voltage cable: mould, resin, connectors and tape.',
        'specs' => ['Voltage grade' => '1.1 kV', 'Type' => 'Straight-through, cast resin', 'Joints' => '1'],
        'options' => ['Cable size'],
        'variants' => [
            '3M-JK-35' => [['16 to 35 sq mm'], 3950_00, 3090_00, 2310_00, 2080_00, 15, 5],
            '3M-JK-95' => [['50 to 95 sq mm'], 5650_00, 4390_00, 3290_00, 2960_00, 10, 5],
        ],
    ],

    // ---- Lighting ----
    [
        'name' => 'RAW CRS70 LED Street Light', 'brand' => 'crompton', 'category' => 'street-lights', 'vendor' => 'lights', 'model' => 'CRS70',
        'hsn' => '940542', 'featured' => true, 'buys' => [1, 4, 6, 20],
        'short' => '70 W LED street light, IP66, for society roads and factory yards.',
        'text' => 'Weatherproof street light with a wide 120° beam. Fits a standard pole arm.',
        'specs' => ['Protection' => 'IP66', 'Beam angle' => '120°', 'Body' => 'Die-cast aluminium', 'Input' => '140 to 270 V AC'],
        'options' => ['Wattage', 'Colour temperature'],
        'variants' => [
            'CRS70-57' => [['70 W', '5700 K'], 4250_00, 3250_00, 2380_00, 2120_00, 35, 10],
            'CRS70-40' => [['70 W', '4000 K'], 4250_00, 3250_00, 2380_00, 2120_00, 20, 10],
        ],
    ],
    [
        'name' => 'DESIRE CRS100 LED Street Light', 'brand' => 'crompton', 'category' => 'street-lights', 'vendor' => 'lights', 'model' => 'CRS100',
        'hsn' => '940542', 'buys' => [1, 4, 6, 20],
        'short' => '100 W LED street light, IP66, for main roads and parking areas.',
        'text' => 'High-output street light with a wide 120° beam for main roads, parking areas and warehouses.',
        'specs' => ['Protection' => 'IP66', 'Beam angle' => '120°', 'Body' => 'Die-cast aluminium', 'Input' => '140 to 270 V AC'],
        'options' => ['Wattage', 'Colour temperature'],
        'variants' => [
            'CRS100-57' => [['100 W', '5700 K'], 5990_00, 4599_00, 3390_00, 3020_00, 30, 10],
            'CRS100-40' => [['100 W', '4000 K'], 5990_00, 4599_00, 3390_00, 3020_00, 15, 8],
        ],
    ],
    [
        'name' => 'Philips LED Street Light', 'brand' => 'philips', 'category' => 'street-lights', 'vendor' => 'lights',
        'hsn' => '940542', 'buys' => [1, 4, 5, 15],
        'short' => 'Slim LED street light in three wattages.',
        'text' => 'Slim aluminium street light with separate driver compartment, for roads and campuses.',
        'specs' => ['Protection' => 'IP66', 'Power factor' => '0.95 or more', 'Surge protection' => '10 kV'],
        'options' => ['Wattage', 'Colour temperature'],
        'variants' => [
            'PHI-SL-50' => [['50 W', '5700 K'], 3490_00, 2690_00, 1990_00, 1790_00, 25, 10],
            'PHI-SL-90' => [['90 W', '5700 K'], 5650_00, 4350_00, 3240_00, 2910_00, 20, 10],
            'PHI-SL-120' => [['120 W', '5700 K'], 7290_00, 5590_00, 4170_00, 3750_00, 3, 8],
        ],
    ],
    [
        'name' => 'Crompton Solar LED Street Light', 'brand' => 'crompton', 'category' => 'street-lights', 'vendor' => 'lights',
        'hsn' => '940541', 'gst' => 500, 'added' => 118, 'published' => 114, 'featured' => true, 'buys' => [1, 3, 4, 10],
        'short' => 'All-in-one solar street light with battery and motion sensor.',
        'text' => 'Solar panel, battery and light in one housing. Switches on at dusk and saves power when nobody is near.',
        'specs' => ['Battery' => 'LiFePO4', 'Autonomy' => '2 nights', 'Protection' => 'IP65'],
        'options' => ['Wattage', 'Colour temperature'],
        'variants' => [
            'CRO-SOL-20' => [['20 W', '6000 K'], 5400_00, 4190_00, 3090_00, 2780_00, 15, 5],
            'CRO-SOL-40' => [['40 W', '6000 K'], 8900_00, 6890_00, 5090_00, 4580_00, 10, 5],
        ],
    ],
    [
        'name' => 'AGNI CRF60/A LED Flood Light', 'brand' => 'crompton', 'category' => 'flood-lights', 'vendor' => 'lights', 'model' => 'CRF60/A',
        'hsn' => '940542', 'featured' => true, 'buys' => [1, 4, 5, 15],
        'short' => '60 W LED flood light, IP66, for facades, signboards and yards.',
        'text' => 'Aluminium flood light with a polycarbonate cover and an even 120° beam.',
        'specs' => ['Protection' => 'IP66', 'Beam angle' => '120°', 'Body' => 'Aluminium', 'Cover' => 'Polycarbonate'],
        'options' => ['Wattage', 'Colour temperature'],
        'variants' => [
            'CRF60-57' => [['60 W', '5700 K'], 2990_00, 2290_00, 1690_00, 1510_00, 40, 15],
            'CRF60-30' => [['60 W', '3000 K'], 2990_00, 2290_00, 1690_00, 1510_00, 25, 10],
        ],
    ],
    [
        'name' => 'Crompton LED Flood Light', 'brand' => 'crompton', 'category' => 'flood-lights', 'vendor' => 'lights',
        'hsn' => '940542', 'buys' => [1, 3, 5, 12],
        'short' => 'High-power LED flood light for grounds, sites and warehouses.',
        'text' => 'Bright, even light for sports grounds, construction sites and loading areas.',
        'specs' => ['Protection' => 'IP66', 'Beam angle' => '90°', 'Surge protection' => '6 kV'],
        'options' => ['Wattage', 'Colour temperature'],
        'variants' => [
            'CRO-FL-100' => [['100 W', '5700 K'], 4590_00, 3490_00, 2590_00, 2330_00, 25, 10],
            'CRO-FL-150' => [['150 W', '5700 K'], 6590_00, 4990_00, 3720_00, 3340_00, 4, 10],
            'CRO-FL-200' => [['200 W', '5700 K'], 8490_00, 6490_00, 4820_00, 4330_00, 15, 5],
        ],
    ],
    [
        'name' => 'Crompton Microwave Motion Sensor', 'brand' => 'crompton', 'category' => 'sensors', 'vendor' => 'lights',
        'hsn' => '9031', 'buys' => [2, 6, 10, 30],
        'short' => 'Switches lights by movement in warehouses, corridors, staircases and restrooms.',
        'text' => 'Sees movement through thin walls and glass. Range, time and light level are set with three small dials.',
        'specs' => ['Range' => '1 to 8 m', 'Time' => '10 s to 12 min', 'Light level' => '3 to 2000 lux'],
        'variants' => [
            'CRO-MWS-8' => [[], 1190_00, 890_00, 640_00, 560_00, 0, 15],
        ],
    ],

    // ---- Fans & Ventilation ----
    [
        'name' => 'Almonard Pedestal Air Circulator', 'brand' => 'almonard', 'category' => 'air-circulators', 'vendor' => 'fans',
        'hsn' => '841459', 'featured' => true, 'buys' => [1, 1, 2, 5],
        'short' => 'Heavy-duty pedestal fan for workshops, halls and factories.',
        'text' => 'High-speed air circulator on a stable pedestal, with aluminium blades and double ball bearings.',
        'specs' => [
            'Oscillation' => '90°', 'Blades' => 'Aluminium', 'Bearings' => 'Double ball', 'Speed' => '1440 rpm',
            'Air delivery' => '150 m³/min (450 mm), 270 m³/min (600 mm), 400 m³/min (750 mm)',
        ],
        'options' => ['Sweep', 'Wattage'],
        'variants' => [
            'ALM-PAC-450' => [['450 mm', '100 W'], 9990_00, 7950_00, 6050_00, 5440_00, 8, 3],
            'ALM-PAC-600' => [['600 mm', '180 W'], 12490_00, 9850_00, 7450_00, 6700_00, 7, 3],
            'ALM-PAC-750' => [['750 mm', '250 W'], 16990_00, 13450_00, 10190_00, 9170_00, 2, 4],
        ],
    ],
    [
        'name' => 'Almonard Wall-mounted Air Circulator', 'brand' => 'almonard', 'category' => 'air-circulators', 'vendor' => 'fans',
        'hsn' => '841459', 'buys' => [1, 2, 2, 5],
        'short' => 'Wall-mounted air circulator where floor space is short.',
        'text' => 'The same motor and blades as the pedestal model on a wall bracket.',
        'specs' => ['Oscillation' => '90°', 'Blades' => 'Aluminium', 'Bearings' => 'Double ball', 'Speed' => '1440 rpm'],
        'options' => ['Sweep', 'Wattage'],
        'variants' => [
            'ALM-WAC-450' => [['450 mm', '100 W'], 9390_00, 7450_00, 5650_00, 5080_00, 6, 3],
            'ALM-WAC-600' => [['600 mm', '180 W'], 11690_00, 9250_00, 7010_00, 6310_00, 6, 3],
        ],
    ],
    [
        'name' => 'Almonard Industrial Exhaust Fan', 'brand' => 'almonard', 'category' => 'exhaust-fans', 'vendor' => 'fans',
        'hsn' => '841459', 'buys' => [1, 2, 2, 6],
        'short' => 'Exhaust fan for kitchens, workshops and process areas.',
        'text' => 'Low-noise exhaust fan with a balanced aluminium impeller for long daily running.',
        'specs' => ['Speed' => '1400 rpm', 'Supply' => 'Single phase, 230 V', 'Impeller' => 'Aluminium'],
        'options' => ['Sweep'],
        'variants' => [
            'ALM-EXH-300' => [['300 mm'], 6290_00, 4950_00, 3720_00, 3350_00, 10, 4],
            'ALM-EXH-380' => [['380 mm'], 7790_00, 6150_00, 4650_00, 4180_00, 8, 4],
            'ALM-EXH-450' => [['450 mm'], 9690_00, 7650_00, 5790_00, 5210_00, 0, 4],
        ],
    ],
    [
        'name' => 'Crompton Industrial Exhaust Fan', 'brand' => 'crompton', 'category' => 'exhaust-fans', 'vendor' => 'fans',
        'hsn' => '841459', 'buys' => [1, 3, 4, 10],
        'short' => 'Compact exhaust fan for shops, pantries and washrooms.',
        'text' => 'Energy-saving exhaust fan with a metal body and bird screen.',
        'specs' => ['Speed' => '1350 rpm', 'Supply' => 'Single phase, 230 V', 'Body' => 'Powder-coated steel'],
        'options' => ['Sweep'],
        'variants' => [
            'CRO-EXH-230' => [['230 mm'], 3490_00, 2690_00, 1990_00, 1790_00, 15, 5],
            'CRO-EXH-300' => [['300 mm'], 4690_00, 3650_00, 2740_00, 2470_00, 10, 5],
        ],
    ],

    // ---- Cooling ----
    [
        'name' => 'Siddhi Vinayak Industrial Air Cooler', 'brand' => 'siddhi-vinayak', 'category' => 'air-coolers', 'vendor' => 'fabrication',
        'hsn' => '847960', 'featured' => true, 'buys' => [1, 1, 1, 4],
        'short' => 'High air throw cooler on wheels for workshops, halls and events.',
        'text' => 'Our own industrial cooler: a strong fan, honeycomb pads on three sides and caster wheels to move it around.',
        'specs' => ['Cooling pads' => 'Honeycomb, 3 sides', 'Wheels' => '4 casters, 2 with brake', 'Body' => 'Powder-coated steel'],
        'options' => ['Tank'],
        'variants' => [
            'SV-COOL-100' => [['100 L'], 18900_00, 14900_00, 11200_00, 9300_00, 8, 3],
            'SV-COOL-150' => [['150 L'], 24900_00, 19900_00, 14990_00, 12450_00, 6, 3],
            'SV-COOL-200' => [['200 L'], 32900_00, 26500_00, 19900_00, 16600_00, 5, 2],
        ],
    ],

    // ---- Panels & Distribution ----
    [
        'name' => 'Siddhi Vinayak Three-phase Distribution Board', 'brand' => 'siddhi-vinayak', 'category' => 'panels-and-distribution', 'vendor' => 'fabrication',
        'hsn' => '853710', 'buys' => [1, 1, 2, 5],
        'short' => 'Ready-wired three-phase distribution board for shops and small factories.',
        'text' => 'Steel enclosure with busbars, neutral links and room for the breakers. Larger boards are made to order.',
        'specs' => ['Rating' => '100 A', 'Enclosure' => 'IP43, powder-coated steel', 'Busbar' => 'Copper'],
        'options' => ['Ways'],
        'variants' => [
            'SV-DB-4' => [['4 way'], 8900_00, 6900_00, 5200_00, 4310_00, 8, 3],
            'SV-DB-8' => [['8 way'], 12500_00, 9800_00, 7380_00, 6120_00, 8, 3],
            'SV-DB-12' => [['12 way'], 17200_00, 13500_00, 10150_00, 8420_00, 5, 2],
        ],
    ],
    [
        'name' => 'Siddhi Vinayak DOL Motor Starter Panel', 'brand' => 'siddhi-vinayak', 'category' => 'panels-and-distribution', 'vendor' => 'fabrication',
        'hsn' => '853710', 'buys' => [1, 1, 2, 5],
        'short' => 'Direct-on-line starter panel for pumps, blowers and compressors.',
        'text' => 'Contactor, overload relay, ammeter and push buttons in one wall-mounted panel, tested before dispatch.',
        'specs' => ['Supply' => 'Three phase, 415 V', 'Protection' => 'Overload and single phasing', 'Enclosure' => 'IP54'],
        'options' => ['Motor size'],
        'variants' => [
            'SV-DOL-5' => [['5 HP'], 6900_00, 5450_00, 4090_00, 3390_00, 8, 3],
            'SV-DOL-10' => [['10 HP'], 8900_00, 6990_00, 5240_00, 4350_00, 6, 3],
        ],
    ],
    [
        'name' => 'Schneider Electric MCB, C Curve', 'brand' => 'schneider-electric', 'category' => 'panels-and-distribution', 'vendor' => 'switchgear',
        'hsn' => '853620', 'buys' => [2, 8, 20, 80],
        'short' => 'Miniature circuit breaker for lighting and motor circuits.',
        'text' => 'DIN-rail circuit breaker with a clear on/off display and 10 kA breaking capacity.',
        'specs' => ['Curve' => 'C', 'Breaking capacity' => '10 kA', 'Mounting' => '35 mm DIN rail'],
        'options' => ['Rating', 'Poles'],
        'variants' => [
            'SCH-C16-1P' => [['16 A', '1 pole'], 298_00, 229_00, 168_00, 149_00, 150, 50],
            'SCH-C32-1P' => [['32 A', '1 pole'], 320_00, 245_00, 180_00, 160_00, 120, 50],
            'SCH-C32-3P' => [['32 A', '3 pole'], 1290_00, 990_00, 735_00, 655_00, 12, 30],
            'SCH-C63-4P' => [['63 A', '4 pole'], 2490_00, 1890_00, 1405_00, 1255_00, 30, 10],
        ],
    ],
    [
        'name' => 'Secure Three-phase Energy Meter', 'brand' => 'secure', 'category' => 'panels-and-distribution', 'vendor' => 'switchgear',
        'hsn' => '902830', 'buys' => [1, 1, 3, 10],
        'short' => 'Digital energy meter for panels and sub-billing.',
        'text' => 'Shows units, voltage, current and power factor for each phase, with a pulse output.',
        'specs' => ['Accuracy' => 'Class 1.0', 'Display' => 'LCD, 7 digits', 'Output' => 'Pulse'],
        'options' => ['Type'],
        'variants' => [
            'SEC-EM-60' => [['Direct, 10 to 60 A'], 3990_00, 3090_00, 2310_00, 2080_00, 20, 8],
            'SEC-EM-CT' => [['CT operated, 5 A'], 5690_00, 4390_00, 3290_00, 2960_00, 10, 4],
        ],
    ],
    [
        'name' => 'Yaskawa Variable Speed Drive', 'brand' => 'yaskawa', 'category' => 'panels-and-distribution', 'vendor' => 'drives',
        'hsn' => '850440', 'buys' => [1, 1, 1, 2],
        'short' => 'Compact drive for pumps, fans and conveyors.',
        'text' => 'Controls the speed of a three-phase motor and saves power at part load. Keypad included.',
        'specs' => ['Supply' => 'Three phase, 415 V', 'Overload' => '150% for 60 s', 'Control' => 'V/f and open-loop vector'],
        'options' => ['Motor size'],
        'variants' => [
            'YAS-VSD-22' => [['2.2 kW'], 23900_00, 18900_00, 14350_00, 12900_00, 5, 2],
            'YAS-VSD-37' => [['3.7 kW'], 29500_00, 23200_00, 17650_00, 15880_00, 5, 2],
            'YAS-VSD-75' => [['7.5 kW'], 44900_00, 35500_00, 26990_00, 24290_00, 3, 1],
        ],
    ],
    [
        'name' => 'Bharat Bijlee Induction Motor', 'brand' => 'bharat-bijlee', 'category' => 'panels-and-distribution', 'vendor' => 'drives',
        'hsn' => '850152', 'buys' => [1, 1, 1, 3],
        'short' => 'Three-phase foot-mounted motor, 1440 rpm.',
        'text' => 'Totally enclosed, fan-cooled motor for pumps, blowers and machines.',
        'specs' => ['Speed' => '1440 rpm', 'Efficiency' => 'IE3', 'Mounting' => 'Foot (B3)', 'Protection' => 'IP55'],
        'options' => ['Motor size'],
        'variants' => [
            'BBL-IM-2' => [['2 HP'], 12490_00, 9790_00, 7440_00, 6690_00, 8, 3],
            'BBL-IM-5' => [['5 HP'], 20900_00, 16450_00, 12490_00, 11240_00, 5, 2],
        ],
    ],

    // ---- Not on the website ----
    [
        // finished, only waiting to be shown
        'name' => 'Philips LED High Bay Light', 'brand' => 'philips', 'category' => 'lighting', 'vendor' => 'lights',
        'hsn' => '940542', 'added' => 19, 'published' => null, 'buys' => [1, 4, 5, 15],
        'short' => 'High bay light for warehouses and factory halls.',
        'text' => 'Hook-mounted high bay light for ceilings of 6 to 12 m.',
        'specs' => ['Protection' => 'IP65', 'Beam angle' => '90°'],
        'options' => ['Wattage', 'Colour temperature'],
        'variants' => [
            'PHI-HB-100' => [['100 W', '5700 K'], 6490_00, 4990_00, 3720_00, 3350_00, 10, 0],
            'PHI-HB-150' => [['150 W', '5700 K'], 8690_00, 6690_00, 4990_00, 4490_00, 10, 0],
        ],
    ],
    [
        // no prices and no photo yet
        'name' => 'Polycab Welding Cable', 'brand' => 'polycab', 'category' => 'wires-and-cables', 'vendor' => 'cables',
        'hsn' => '854449', 'unit' => 'METRE', 'added' => 18, 'published' => null, 'photo' => false, 'buys' => [10, 30, 50, 100],
        'short' => 'Flexible copper welding cable, sold by the metre.',
        'text' => null,
        'specs' => ['Conductor' => 'Flexible copper'],
        'options' => ['Cable size'],
        'variants' => [
            'POL-WC-35' => [['35 sq mm'], null, null, null, 182_00, 200, 0],
        ],
    ],
    [
        // no photo yet
        'name' => 'Schneider Electric Isolator', 'brand' => 'schneider-electric', 'category' => 'panels-and-distribution', 'vendor' => 'switchgear',
        'hsn' => '853650', 'added' => 18, 'published' => null, 'photo' => false, 'buys' => [1, 2, 5, 20],
        'short' => 'Main switch for distribution boards.',
        'text' => 'DIN-rail isolator for switching off a whole board.',
        'specs' => ['Mounting' => '35 mm DIN rail'],
        'options' => ['Rating', 'Poles'],
        'variants' => [
            'SCH-ISO-63' => [['63 A', '4 pole'], 1590_00, 1220_00, 905_00, 810_00, 20, 0],
        ],
    ],
    [
        // no longer sold
        'name' => 'Philips CFL Flood Light', 'brand' => 'philips', 'category' => 'flood-lights', 'vendor' => 'lights',
        'hsn' => '940549', 'archived' => 90, 'buys' => [1, 3, 4, 10],
        'short' => 'Older CFL flood light, replaced by the LED models.',
        'text' => 'Kept for old orders only.',
        'specs' => ['Lamp' => 'CFL', 'Protection' => 'IP54'],
        'options' => ['Wattage'],
        'variants' => [
            'PHI-CFL-65' => [['65 W'], 1890_00, 1390_00, 1050_00, 950_00, 4, 0],
        ],
    ],
]);
