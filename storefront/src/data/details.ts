/**
 * SAMPLE DATA, copied from frontend/src/server/catalog/sample-data.ts for the product page.
 * Prices, MRPs, stock, SKUs, warranties, lead times and most specs are made up. Replace this whole file
 * with the client's product and price list (info.md Q11) before the site goes live.
 */
export type Variant = { price: number; mrp?: number; stock: number; sku: string };
export type Details = {
  highlights: string[];
  specs: [string, string][];
  about: string[];
  /** Printed after the price: "per coil (90 m)". */
  per: string;
  /** Keyed by the option value that sets the price. "" when there is nothing to choose. */
  variants?: Record<string, Variant>;
  /** Made-to-order panels have no price: how long it takes, and what is included. */
  quote?: [string, string];
};

export const DETAILS: Record<string, Details> = {
  crs70: {
    highlights: ["IP66 · 120° beam", "5700 K"],
    per: "per piece",
    variants: {
      "70 W": { price: 4850, mrp: 6200, stock: 3, sku: "RAW-CRS70-70W" },
      "100 W": { price: 6450, mrp: 8100, stock: 14, sku: "RAW-CRS70-100W" },
    },
    about: [
      "The RAW CRS70 has a die-cast aluminium body that carries heat away from the LEDs, so the light keeps its brightness through long night shifts. It is sealed to IP66 against dust and monsoon rain.",
      "The 120° beam spreads light evenly across a two-lane road from a standard pole. Fits 40–60 mm pole spigots.",
    ],
    specs: [["Wattage", "70 W / 100 W"], ["Ingress protection", "IP66"], ["Beam angle", "120°"], ["Colour temperature", "5700 K (daylight)"], ["Input voltage", "140–270 V AC"], ["Body", "Die-cast aluminium"], ["Mounting", "Pole spigot, 40–60 mm"], ["Surge protection", "4 kV"], ["Warranty", "2 years"]],
  },
  crs100: {
    highlights: ["IP66 · Die-cast housing", "5700 K"],
    per: "per piece",
    variants: {
      "100 W": { price: 6950, mrp: 8590, stock: 12, sku: "DES-CRS100-100W" },
      "120 W": { price: 7850, mrp: 9700, stock: 9, sku: "DES-CRS100-120W" },
    },
    about: ["The DESIRE CRS100 lights wider roads and gate areas from taller poles. The sealed die-cast housing is rated IP66 and the 120° optic avoids dark patches between poles."],
    specs: [["Wattage", "100 W / 120 W"], ["Ingress protection", "IP66"], ["Beam angle", "120°"], ["Colour temperature", "5700 K (daylight)"], ["Input voltage", "140–270 V AC"], ["Body", "Die-cast aluminium"], ["Warranty", "2 years"]],
  },
  crf60a: {
    highlights: ["IP66 · Aluminium body", "120°"],
    per: "per piece",
    variants: {
      "100 W": { price: 3240, mrp: 4100, stock: 22, sku: "AGNI-CRF60A-100W" },
      "150 W": { price: 4390, mrp: 5500, stock: 9, sku: "AGNI-CRF60A-150W" },
      "200 W": { price: 5640, mrp: 7100, stock: 6, sku: "AGNI-CRF60A-200W" },
    },
    about: ["The AGNI CRF60/A pairs an aluminium body with a tough polycarbonate cover. It is rated IP66 and spreads a wide 120° beam, so fewer fittings cover a yard.", "A swivel bracket lets you aim it on walls, poles or sheds."],
    specs: [["Wattage", "100 W / 150 W / 200 W"], ["Ingress protection", "IP66"], ["Beam angle", "120°"], ["Body", "Aluminium"], ["Cover", "Polycarbonate"], ["Colour temperature", "6500 K"], ["Mounting", "Swivel bracket"]],
  },
  "motion-sensor": {
    highlights: ["Range 1–8 m", "10 s–12 min"],
    per: "per piece",
    variants: { "": { price: 890, mrp: 1150, stock: 40, sku: "SV-MWS-360" } },
    about: ["The microwave sensor sees movement through thin partitions and in the dark, then switches the light off after the delay you set. Adjust range, time and light level with the dials."],
    specs: [["Detection range", "1–8 m (adjustable)"], ["Time delay", "10 s – 12 min"], ["Light level", "3–2000 lux"], ["Detection angle", "360°"], ["Load", "Up to 1200 W (resistive)"], ["Supply", "220–240 V AC"], ["Use", "Warehouses, corridors, staircases, restrooms"]],
  },
  "house-wire": {
    highlights: ["FR · FR-LSH · HFFR", "90 m coil"],
    per: "per coil (90 m)",
    // ponytail: priced by size only, using the sample HFFR prices. Price by type too once the real list is in.
    variants: {
      "1 sq mm": { price: 1640, mrp: 2050, stock: 25, sku: "FIN-HW-1.0" },
      "1.5 sq mm": { price: 2390, mrp: 2990, stock: 30, sku: "FIN-HW-1.5" },
      "2.5 sq mm": { price: 3799, mrp: 4750, stock: 14, sku: "FIN-HW-2.5" },
    },
    about: [
      "FR insulation slows the spread of fire. FR-LSH does the same and gives off less smoke, which matters in shops and offices. HFFR gives off no halogen gases and very little smoke, for hospitals, schools and server rooms.",
      "Multi-strand annealed copper bends easily through conduits. Sold in 90 m coils. Pick the colour for phase, neutral and earth.",
    ],
    specs: [["Size", "1 / 1.5 / 2.5 sq mm"], ["Conductor", "Multi-strand annealed copper"], ["Insulation", "FR, FR-LSH or HFFR"], ["Voltage grade", "1100 V"], ["Coil length", "90 m"], ["Standard", "IS 694"]],
  },
  "panel-wire": {
    highlights: ["Panel & machine wiring", "FR"],
    per: "per metre",
    variants: {
      "2.5 sq mm": { price: 68, stock: 900, sku: "FIN-PW-2.5" },
      "4 sq mm": { price: 106, stock: 650, sku: "FIN-PW-4" },
      "6 sq mm": { price: 152, stock: 420, sku: "FIN-PW-6" },
    },
    about: ["Flexible copper wire cut to the length you need, for the inside of control and distribution panels. Use a different colour for each circuit so the panel is easy to read later."],
    specs: [["Size", "2.5 / 4 / 6 sq mm"], ["Conductor", "Flexible copper"], ["Insulation", "FR PVC"], ["Voltage grade", "1100 V"], ["Sold by", "Metre"]],
  },
  "industrial-cable": {
    highlights: ["Aluminium · XLPE", "Armoured"],
    per: "per metre",
    variants: {
      "3.5 core 25 sq mm": { price: 245, stock: 600, sku: "FIN-IC-3.5C-25" },
      "3.5 core 50 sq mm": { price: 410, stock: 300, sku: "FIN-IC-3.5C-50" },
    },
    about: ["XLPE-insulated aluminium conductors with steel strip armour, for burying in trenches or running on cable trays between buildings."],
    specs: [["Size", "3.5 core, 25 / 50 sq mm"], ["Conductor", "Aluminium"], ["Insulation", "XLPE"], ["Armour", "Galvanised steel strip"], ["Voltage grade", "1.1 kV"], ["Sold by", "Metre"]],
  },
  "solar-cable": {
    highlights: ["Tinned copper", "UV resistant"],
    per: "per metre",
    variants: {
      "4 sq mm": { price: 62, stock: 1200, sku: "FIN-SOLAR-4" },
      "6 sq mm": { price: 88, stock: 800, sku: "FIN-SOLAR-6" },
    },
    about: ["Tinned copper conductors with an electron-beam cross-linked sheath that resists sunlight, heat and ozone on rooftops."],
    specs: [["Size", "4 / 6 sq mm"], ["Conductor", "Tinned annealed copper"], ["Voltage", "1.5 kV DC"], ["Sheath", "UV-resistant, halogen-free"], ["Sold by", "Metre"]],
  },
  "distribution-cabinet": {
    highlights: ["Three phase · Double door", "Made to order"],
    per: "per panel",
    quote: ["Usually 7–10 days", "Site visit and drawing included"],
    about: ["A double-door three-phase cabinet with a separate incomer section, designed for your loads and installed at your site.", "Every panel is tested before dispatch and comes with a wiring diagram."],
    specs: [["Supply", "Three phase"], ["Ways", "4 / 8 / 12"], ["Enclosure", "Powder-coated CRCA steel"], ["Testing", "Before dispatch"], ["Installation", "By our team"], ["Lead time", "Usually 7–10 days"]],
  },
  "starter-panel": {
    highlights: ["Designed for your load", "Installed by us"],
    per: "per panel",
    quote: ["Usually 7–10 days", "Site visit and drawing included"],
    about: ["Tell us your motors and loads; our engineers draw the panel, build it in our workshop and install it at your site. DOL, star-delta and soft-starter panels are available.", "Every panel is tested before dispatch and comes with a wiring diagram."],
    specs: [["Types", "DOL, star-delta, soft starter"], ["Enclosure", "Powder-coated CRCA steel"], ["Testing", "Before dispatch"], ["Installation", "By our team"], ["Lead time", "Usually 7–10 days"]],
  },
  "lt-ht-panel": {
    highlights: ["Designed to your drawing", "Tested before dispatch"],
    per: "per panel",
    quote: ["Usually 3–4 weeks", "Site survey and drawing included"],
    about: ["Power control and motor control centres, built to your single-line diagram. We handle design, fabrication, testing, installation and liaisoning for approvals."],
    specs: [["Types", "LT, HT, PCC, MCC"], ["Voltage", "415 V LT, 11 kV HT"], ["Testing", "Routine tests before dispatch"], ["Lead time", "Usually 3–4 weeks"]],
  },
  "air-circulator": {
    highlights: ["90° oscillation · 1440 rpm", "Al blades"],
    per: "per piece",
    variants: {
      "450 mm": { price: 6900, mrp: 8200, stock: 12, sku: "ALM-PAC-450" },
      "600 mm": { price: 7890, mrp: 9490, stock: 18, sku: "ALM-PAC-600" },
      "750 mm": { price: 9790, mrp: 11700, stock: 4, sku: "ALM-PAC-750" },
    },
    about: ["Aluminium blades and a 1440 rpm motor push air across large floors. The head oscillates through 90° and the double ball bearings keep it running quietly through long shifts."],
    specs: [["Sweep", "450 / 600 / 750 mm"], ["Power", "100 / 180 / 250 W"], ["Speed", "1440 rpm"], ["Oscillation", "90°"], ["Blades", "Aluminium"], ["Bearings", "Double ball bearing"]],
  },
  "exhaust-fan": {
    highlights: ["Low noise · Energy efficient", "Wall mount"],
    per: "per piece",
    variants: {
      "300 mm": { price: 2650, mrp: 3100, stock: 30, sku: "SV-EXH-300" },
      "450 mm": { price: 3650, mrp: 4300, stock: 21, sku: "SV-EXH-450" },
      "600 mm": { price: 5200, mrp: 6100, stock: 7, sku: "SV-EXH-600" },
    },
    about: ["A low-noise, energy-efficient exhaust fan for wall openings. Metal blades and a powder-coated frame handle dusty, warm air."],
    specs: [["Sweep", "300 / 450 / 600 mm"], ["Speed", "1350 rpm"], ["Mounting", "Wall"], ["Blades", "Metal"]],
  },
  "air-cooler": {
    highlights: ["High air throw", "Caster wheels"],
    per: "per piece",
    variants: {
      "100 L": { price: 14490, mrp: 17900, stock: 5, sku: "SV-COOL-100L" },
      "150 L": { price: 18900, mrp: 22500, stock: 2, sku: "SV-COOL-150L" },
    },
    about: ["Built by Siddhi Vinayak for hot Gujarat shop floors. A large tank and high air throw cool wide areas, and caster wheels let one person move it between bays."],
    specs: [["Tank", "100 L / 150 L"], ["Air throw", "Up to 18 m"], ["Pads", "Honeycomb cooling pads"], ["Mobility", "Heavy-duty caster wheels"], ["Supply", "230 V AC"]],
  },
};
