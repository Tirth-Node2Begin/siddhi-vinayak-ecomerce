import "server-only";

import { exFromIncl } from "@/shared/gst";
import type { CategoryNode, ProductBadge, ProductImage, ProductSpec } from "@/shared/types/catalog";

/**
 * SAMPLE CATALOGUE — development only.
 *
 * Shaped like the database rows (database.md §5): prices are stored
 * EXCLUDING GST, in whole paise, with both buyer prices and the cost price.
 * Only the server ever sees these rows; the store gets them through
 * toViewerProduct(). Replace with the Prisma catalogue service once the
 * client's product list (info.md Q11) is loaded. Facts from the client's
 * Instagram (info.md §1.1) are used where known; other specs are examples.
 */
export const IS_SAMPLE_CATALOGUE = true;

const GST_18 = 1800;

/**
 * Sample prices are written as the GST-inclusive rupee figure a buyer sees.
 * Some whole-rupee figures can't be reached exactly from a whole-paise
 * GST-exclusive price (₹7,900 at 18% gives ₹7,900.01), so step to the nearest
 * whole-rupee figure that can.
 */
function ex(rupeesInclGst: number): number {
  for (let step = 0; step < 50; step++) {
    for (const rupees of step === 0 ? [rupeesInclGst] : [rupeesInclGst + step, rupeesInclGst - step]) {
      const hit = exFromIncl(rupees * 100, GST_18);
      if (hit.exact) return hit.exPaise;
    }
  }
  return exFromIncl(rupeesInclGst * 100, GST_18).exPaise;
}

export type VariantRow = {
  id: string;
  sku: string;
  label: string;
  options: Record<string, string>;
  swatch?: string;
  mrpPaise: number | null;
  customerPricePaise: number;
  retailerPricePaise: number;
  costPricePaise: number;
  stockOnHand: number;
  lowStockLevel: number;
  active: boolean;
};

export type ProductRow = {
  id: string;
  slug: string;
  name: string;
  brandSlug: string;
  modelNumber: string;
  categorySlug: string;
  unit: "PIECE" | "METRE" | "COIL" | "SET";
  unitLabel: string;
  gstRateBp: number;
  /** First image is the main photo. */
  gallery: [ProductImage, ...ProductImage[]];
  highlights: [string, string?];
  badges: ProductBadge[];
  published: boolean;
  publishedAt: string;
  homeRank?: number;
  summary: string;
  description: string[];
  specs: ProductSpec[];
} & (
  | { kind: "BUYABLE"; optionName: string; defaultVariant: number; variants: VariantRow[]; priceNote?: string }
  | { kind: "QUOTE"; quoteTypes: string[]; leadTime: string; quoteNote: string }
);

function variant(
  id: string,
  sku: string,
  label: string,
  optionName: string,
  inclRupees: number,
  opts: { mrp?: number; stock?: number; low?: number; swatch?: string; retailShare?: number } = {},
): VariantRow {
  const customer = ex(inclRupees);
  const retailer = Math.round(customer * (opts.retailShare ?? 0.84));
  return {
    id,
    sku,
    label,
    options: { [optionName]: label },
    swatch: opts.swatch,
    mrpPaise: opts.mrp ? ex(opts.mrp) : null,
    customerPricePaise: customer,
    retailerPricePaise: retailer,
    costPricePaise: Math.round(retailer * 0.86),
    stockOnHand: opts.stock ?? 40,
    lowStockLevel: opts.low ?? 5,
    active: true,
  };
}

const photo = (src: string, alt: string, position?: string): ProductImage => ({ src, alt, position });
const placeholder = (alt: string, kind: Extract<ProductImage, { src: null }>["placeholder"]): ProductImage => ({
  src: null,
  alt,
  placeholder: kind,
});

export const BRANDS: { slug: string; name: string; featured: boolean; about?: string }[] = [
  { slug: "finolex", name: "Finolex", featured: true, about: "House wires, panel wires and solar cables." },
  { slug: "schneider-electric", name: "Schneider Electric", featured: true, about: "Switchgear, distribution boards and controls." },
  { slug: "crompton", name: "Crompton", featured: true, about: "Fans, exhaust fans and LED lighting." },
  { slug: "polycab", name: "Polycab", featured: true, about: "Power, control and armoured cables." },
  { slug: "philips", name: "Philips", featured: true, about: "LED flood, high-bay and street lighting." },
  { slug: "almonard", name: "Almonard", featured: true, about: "Industrial air circulators and fans." },
  { slug: "bharat-bijlee", name: "Bharat Bijlee", featured: true },
  { slug: "yaskawa", name: "Yaskawa", featured: true },
  { slug: "3m", name: "3M", featured: true },
  { slug: "secure", name: "Secure", featured: true },
  { slug: "raw", name: "RAW", featured: false },
  { slug: "desire", name: "DESIRE", featured: false },
  { slug: "agni", name: "AGNI", featured: false },
  { slug: "siddhi-vinayak", name: "Siddhi Vinayak", featured: false, about: "Our own panels and air coolers, built in Palsana." },
];

export const CATEGORIES: CategoryNode[] = [
  {
    slug: "lighting",
    name: "Lighting",
    blurb: "Street, flood, high-bay and sensors",
    image: { src: "/images/sample/warehouse-a.jpg", alt: "" },
    children: [
      { slug: "street-lights", name: "LED street lights", blurb: "IP66, 70–120 W" },
      { slug: "flood-lights", name: "Flood lights", blurb: "Yards, facades and sheds" },
      { slug: "high-bay-lights", name: "High-bay lights", blurb: "For 6–12 m ceilings" },
      { slug: "sensors-controls", name: "Sensors & controls", blurb: "Motion sensors, timers" },
    ],
  },
  {
    slug: "wires-cables",
    name: "Wires & Cables",
    blurb: "House, panel and solar",
    image: { src: "/images/sample/reels.jpg", alt: "" },
    children: [
      { slug: "house-wires", name: "House wires", blurb: "FR, FR-LSH and HFFR" },
      { slug: "power-cables", name: "Power & control cables", blurb: "Multi-core, armoured" },
      { slug: "solar-cables", name: "Solar cables", blurb: "DC cables for PV plants" },
    ],
  },
  {
    slug: "fans-ventilation",
    name: "Fans & Ventilation",
    blurb: "Circulators and exhaust",
    image: { src: "/images/sample/exhaust.jpg", alt: "" },
    children: [
      { slug: "air-circulators", name: "Air circulators", blurb: "450 / 600 / 750 mm" },
      { slug: "exhaust-fans", name: "Exhaust fans", blurb: "Low noise, wall mount" },
    ],
  },
  {
    slug: "cooling",
    name: "Cooling",
    blurb: "Air coolers and plant cooling",
    image: { src: "/images/sample/fan-pedestal.jpg", alt: "", position: "70% 40%" },
    children: [{ slug: "air-coolers", name: "Industrial air coolers", blurb: "High air throw, on wheels" }],
  },
  {
    slug: "switchgear-panels",
    name: "Switchgear & Panels",
    blurb: "MCBs, DBs, starters",
    image: { src: "/images/sample/panel-a.jpg", alt: "" },
    children: [
      { slug: "switchgear", name: "MCBs & switchgear", blurb: "MCB, RCCB, MCCB" },
      { slug: "distribution-boards", name: "Distribution boards", blurb: "Single and three phase" },
      { slug: "starter-panels", name: "Starter panels", blurb: "Made to order" },
      { slug: "lt-ht-panels", name: "LT / HT panels", blurb: "Designed and installed" },
    ],
  },
];

export const PRODUCTS: ProductRow[] = [
  /* ---------- Lighting ---------- */
  {
    id: "p_raw_crs70",
    slug: "raw-crs70-led-street-light",
    name: "LED Street Light, die-cast body",
    brandSlug: "raw",
    modelNumber: "CRS70",
    categorySlug: "street-lights",
    unit: "PIECE",
    unitLabel: "per piece",
    gstRateBp: GST_18,
    gallery: [
      photo("/images/sample/street-dusk.jpg", "LED street lights on poles at dusk", "30% 50%"),
      photo("/images/sample/street-road.jpg", "Road at night lit by LED street lights", "50% 60%"),
    ],
    highlights: ["IP66 · 120° beam", "5700 K"],
    badges: ["BESTSELLER"],
    published: true,
    publishedAt: "2026-11-02",
    homeRank: 1,
    summary: "Weather-sealed LED street light for internal roads, campuses and plant gates.",
    description: [
      "The RAW CRS70 has a die-cast aluminium body that carries heat away from the LEDs, so the light keeps its brightness through long night shifts. It is sealed to IP66 against dust and monsoon rain.",
      "The 120° beam spreads light evenly across a two-lane road from a standard pole. Fits 40–60 mm pole spigots.",
    ],
    specs: [
      { name: "Wattage", value: "70 W / 100 W" },
      { name: "Ingress protection", value: "IP66" },
      { name: "Beam angle", value: "120°" },
      { name: "Colour temperature", value: "5700 K (daylight)" },
      { name: "Input voltage", value: "140–270 V AC" },
      { name: "Body", value: "Die-cast aluminium" },
      { name: "Mounting", value: "Pole spigot, 40–60 mm" },
      { name: "Surge protection", value: "4 kV" },
      { name: "Warranty", value: "2 years" },
    ],
    kind: "BUYABLE",
    optionName: "Wattage",
    defaultVariant: 0,
    variants: [
      variant("v_crs70_70w", "RAW-CRS70-70W", "70 W", "Wattage", 4850, { mrp: 6200, stock: 3 }),
      variant("v_crs70_100w", "RAW-CRS70-100W", "100 W", "Wattage", 6450, { mrp: 8100, stock: 14 }),
    ],
  },
  {
    id: "p_desire_crs100",
    slug: "desire-crs100-led-street-light",
    name: "LED Street Light, high output",
    brandSlug: "desire",
    modelNumber: "CRS100",
    categorySlug: "street-lights",
    unit: "PIECE",
    unitLabel: "per piece",
    gstRateBp: GST_18,
    gallery: [photo("/images/sample/street-head.jpg", "LED street light head on a pole")],
    highlights: ["IP66 · Die-cast housing", "5700 K"],
    badges: [],
    published: true,
    publishedAt: "2026-12-10",
    summary: "Higher-output street light for main roads and wide factory gates.",
    description: [
      "The DESIRE CRS100 lights wider roads and gate areas from taller poles. The sealed die-cast housing is rated IP66 and the 120° optic avoids dark patches between poles.",
    ],
    specs: [
      { name: "Wattage", value: "100 W / 120 W" },
      { name: "Ingress protection", value: "IP66" },
      { name: "Beam angle", value: "120°" },
      { name: "Colour temperature", value: "5700 K (daylight)" },
      { name: "Input voltage", value: "140–270 V AC" },
      { name: "Body", value: "Die-cast aluminium" },
      { name: "Warranty", value: "2 years" },
    ],
    kind: "BUYABLE",
    optionName: "Wattage",
    defaultVariant: 0,
    variants: [
      variant("v_crs100_100w", "DES-CRS100-100W", "100 W", "Wattage", 6950, { mrp: 8590, stock: 12 }),
      variant("v_crs100_120w", "DES-CRS100-120W", "120 W", "Wattage", 7850, { mrp: 9700, stock: 9 }),
    ],
  },
  {
    id: "p_agni_crf60",
    slug: "agni-crf60a-led-flood-light",
    name: "LED Flood Light, polycarbonate cover",
    brandSlug: "agni",
    modelNumber: "CRF60/A",
    categorySlug: "flood-lights",
    unit: "PIECE",
    unitLabel: "per piece",
    gstRateBp: GST_18,
    gallery: [photo("/images/sample/flood.jpg", "LED flood lights mounted on a pole", "20% 40%")],
    highlights: ["IP66 · Aluminium body", "120°"],
    badges: [],
    published: true,
    publishedAt: "2026-10-18",
    homeRank: 2,
    summary: "Rugged flood light for yards, loading bays and building facades.",
    description: [
      "The AGNI CRF60/A pairs an aluminium body with a tough polycarbonate cover. It is rated IP66 and spreads a wide 120° beam, so fewer fittings cover a yard.",
      "A swivel bracket lets you aim it on walls, poles or sheds.",
    ],
    specs: [
      { name: "Wattage", value: "100 W / 150 W / 200 W" },
      { name: "Ingress protection", value: "IP66" },
      { name: "Beam angle", value: "120°" },
      { name: "Body", value: "Aluminium" },
      { name: "Cover", value: "Polycarbonate" },
      { name: "Colour temperature", value: "6500 K" },
      { name: "Mounting", value: "Swivel bracket" },
    ],
    kind: "BUYABLE",
    optionName: "Wattage",
    defaultVariant: 0,
    variants: [
      variant("v_crf60_100w", "AGNI-CRF60A-100W", "100 W", "Wattage", 3240, { mrp: 4100, stock: 22 }),
      variant("v_crf60_150w", "AGNI-CRF60A-150W", "150 W", "Wattage", 4390, { mrp: 5500, stock: 9 }),
      variant("v_crf60_200w", "AGNI-CRF60A-200W", "200 W", "Wattage", 5640, { mrp: 7100, stock: 6 }),
    ],
  },
  {
    id: "p_philips_flood",
    slug: "philips-led-flood-light-slim",
    name: "LED Flood Light, slim body",
    brandSlug: "philips",
    modelNumber: "",
    categorySlug: "flood-lights",
    unit: "PIECE",
    unitLabel: "per piece",
    gstRateBp: GST_18,
    gallery: [photo("/images/sample/flood2.jpg", "Slim LED flood light")],
    highlights: ["IP65 · Slim body", "6500 K"],
    badges: [],
    published: true,
    publishedAt: "2026-12-01",
    summary: "Slim, light flood light for signage, sheds and boundary walls.",
    description: ["A slim, lightweight flood light that is easy to mount on boundary walls and shed fronts. Rated IP65 for outdoor use."],
    specs: [
      { name: "Wattage", value: "50 W / 100 W / 150 W" },
      { name: "Ingress protection", value: "IP65" },
      { name: "Colour temperature", value: "6500 K" },
      { name: "Body", value: "Aluminium, slim profile" },
      { name: "Warranty", value: "2 years" },
    ],
    kind: "BUYABLE",
    optionName: "Wattage",
    defaultVariant: 1,
    variants: [
      variant("v_phflood_50w", "PHL-FL-50W", "50 W", "Wattage", 1899, { mrp: 2450, stock: 30 }),
      variant("v_phflood_100w", "PHL-FL-100W", "100 W", "Wattage", 3150, { mrp: 3990, stock: 18 }),
      variant("v_phflood_150w", "PHL-FL-150W", "150 W", "Wattage", 4590, { mrp: 5800, stock: 0 }),
    ],
  },
  {
    id: "p_philips_highbay",
    slug: "philips-led-high-bay-light",
    name: "LED High-Bay Light",
    brandSlug: "philips",
    modelNumber: "",
    categorySlug: "high-bay-lights",
    unit: "PIECE",
    unitLabel: "per piece",
    gstRateBp: GST_18,
    gallery: [photo("/images/sample/warehouse-b.jpg", "LED high-bay lights on a warehouse ceiling", "60% 0%")],
    highlights: ["For 8–12 m ceilings", "120°"],
    badges: ["NEW"],
    published: true,
    publishedAt: "2026-12-15",
    homeRank: 5,
    summary: "Bright, even light for warehouses and factory floors with high ceilings.",
    description: [
      "Replaces 250–400 W metal-halide fittings with a fraction of the power. The 120° optic suits racks and open floors at 8–12 m mounting height.",
    ],
    specs: [
      { name: "Wattage", value: "100 W / 150 W / 200 W" },
      { name: "Mounting height", value: "8–12 m" },
      { name: "Beam angle", value: "120°" },
      { name: "Colour temperature", value: "5700 K" },
      { name: "Ingress protection", value: "IP65" },
      { name: "Mounting", value: "Hook or bracket" },
      { name: "Warranty", value: "3 years" },
    ],
    kind: "BUYABLE",
    optionName: "Wattage",
    defaultVariant: 1,
    variants: [
      variant("v_hb_100w", "PHL-HB-100W", "100 W", "Wattage", 5250, { mrp: 6400, stock: 16 }),
      variant("v_hb_150w", "PHL-HB-150W", "150 W", "Wattage", 6750, { mrp: 8290, stock: 25 }),
      variant("v_hb_200w", "PHL-HB-200W", "200 W", "Wattage", 8400, { mrp: 10300, stock: 8 }),
    ],
  },
  {
    id: "p_crompton_highbay",
    slug: "crompton-led-high-bay-light",
    name: "LED High-Bay Light, compact",
    brandSlug: "crompton",
    modelNumber: "",
    categorySlug: "high-bay-lights",
    unit: "PIECE",
    unitLabel: "per piece",
    gstRateBp: GST_18,
    gallery: [photo("/images/sample/warehouse-a.jpg", "Warehouse lit by LED high-bay lights", "50% 20%")],
    highlights: ["For 6–10 m ceilings", "90°"],
    badges: [],
    published: true,
    publishedAt: "2026-11-20",
    summary: "Compact high-bay for workshops and lower warehouse roofs.",
    description: ["A compact high-bay for 6–10 m roofs. The narrower 90° beam puts more light on the floor between racks."],
    specs: [
      { name: "Wattage", value: "100 W / 150 W" },
      { name: "Mounting height", value: "6–10 m" },
      { name: "Beam angle", value: "90°" },
      { name: "Colour temperature", value: "6500 K" },
      { name: "Ingress protection", value: "IP65" },
    ],
    kind: "BUYABLE",
    optionName: "Wattage",
    defaultVariant: 0,
    variants: [
      variant("v_crhb_100w", "CRM-HB-100W", "100 W", "Wattage", 4690, { mrp: 5900, stock: 20 }),
      variant("v_crhb_150w", "CRM-HB-150W", "150 W", "Wattage", 6190, { mrp: 7600, stock: 11 }),
    ],
  },
  {
    id: "p_microwave_sensor",
    slug: "microwave-motion-sensor",
    name: "Microwave Motion Sensor",
    brandSlug: "schneider-electric",
    modelNumber: "",
    categorySlug: "sensors-controls",
    unit: "PIECE",
    unitLabel: "per piece",
    gstRateBp: GST_18,
    gallery: [placeholder("Microwave motion sensor", "sensor")],
    highlights: ["Range 1–8 m", "10 s–12 min"],
    badges: [],
    published: true,
    publishedAt: "2026-11-28",
    summary: "Switches lights on only when someone is there: warehouses, corridors, stairs and restrooms.",
    description: [
      "The microwave sensor sees movement through thin partitions and in the dark, then switches the light off after the delay you set. Adjust range, time and light level with the dials.",
    ],
    specs: [
      { name: "Detection range", value: "1–8 m (adjustable)" },
      { name: "Time delay", value: "10 s – 12 min" },
      { name: "Light level", value: "3–2000 lux" },
      { name: "Detection angle", value: "360°" },
      { name: "Load", value: "Up to 1200 W (resistive)" },
      { name: "Supply", value: "220–240 V AC" },
      { name: "Use", value: "Warehouses, corridors, staircases, restrooms" },
    ],
    kind: "BUYABLE",
    optionName: "Type",
    defaultVariant: 0,
    variants: [variant("v_mws_std", "SE-MWS-360", "Standard", "Type", 890, { mrp: 1150, stock: 40 })],
  },

  /* ---------- Wires & cables ---------- */
  {
    id: "p_finolex_frlsh",
    slug: "finolex-fr-lsh-house-wire-1-5-sq-mm",
    name: "FR-LSH House Wire, copper",
    brandSlug: "finolex",
    modelNumber: "FR-LSH 1.5",
    categorySlug: "house-wires",
    unit: "COIL",
    unitLabel: "per coil (90 m)",
    gstRateBp: GST_18,
    gallery: [photo("/images/sample/wires-colour.jpg", "Coils of coloured house wire")],
    highlights: ["FR-LSH · 1.5 sq mm", "90 m coil"],
    badges: ["BESTSELLER"],
    published: true,
    publishedAt: "2026-09-30",
    homeRank: 3,
    summary: "Flame-retardant, low-smoke copper wire for homes, shops and offices.",
    description: [
      "FR-LSH insulation slows the spread of fire and gives off less smoke, which matters in shops and offices. Multi-strand annealed copper bends easily through conduits.",
      "Sold in 90 m coils. Pick the colour for phase, neutral and earth.",
    ],
    specs: [
      { name: "Size", value: "1.5 sq mm" },
      { name: "Conductor", value: "Multi-strand annealed copper" },
      { name: "Insulation", value: "FR-LSH PVC" },
      { name: "Voltage grade", value: "1100 V" },
      { name: "Coil length", value: "90 m" },
      { name: "Standard", value: "IS 694" },
    ],
    kind: "BUYABLE",
    optionName: "Colour",
    defaultVariant: 0,
    variants: [
      variant("v_frlsh_red", "FIN-FRLSH-1.5-RED", "Red", "Colour", 2190, { mrp: 2780, swatch: "#C8102E", stock: 60 }),
      variant("v_frlsh_black", "FIN-FRLSH-1.5-BLK", "Black", "Colour", 2190, { mrp: 2780, swatch: "#1C1C1C", stock: 48 }),
      variant("v_frlsh_blue", "FIN-FRLSH-1.5-BLU", "Blue", "Colour", 2190, { mrp: 2780, swatch: "#1D4F91", stock: 35 }),
      variant("v_frlsh_yellow", "FIN-FRLSH-1.5-YEL", "Yellow", "Colour", 2190, { mrp: 2780, swatch: "#E8B500", stock: 0 }),
      variant("v_frlsh_green", "FIN-FRLSH-1.5-GRN", "Green", "Colour", 2190, { mrp: 2780, swatch: "#1F8A4C", stock: 20 }),
    ],
  },
  {
    id: "p_finolex_hffr",
    slug: "finolex-hffr-house-wire",
    name: "HFFR House Wire, halogen-free",
    brandSlug: "finolex",
    modelNumber: "HFFR",
    categorySlug: "house-wires",
    unit: "COIL",
    unitLabel: "per coil (90 m)",
    gstRateBp: GST_18,
    gallery: [photo("/images/sample/wires-colour.jpg", "Coils of house wire", "80% 30%")],
    highlights: ["HFFR · Low smoke", "90 m coil"],
    badges: [],
    published: true,
    publishedAt: "2026-12-05",
    summary: "Halogen-free wire for hospitals, schools and server rooms.",
    description: [
      "HFFR insulation gives off no halogen gases and very little smoke in a fire, so people can see exits and equipment isn't damaged by corrosive fumes.",
    ],
    specs: [
      { name: "Conductor", value: "Multi-strand annealed copper" },
      { name: "Insulation", value: "Halogen-free flame retardant (HFFR)" },
      { name: "Voltage grade", value: "1100 V" },
      { name: "Coil length", value: "90 m" },
    ],
    kind: "BUYABLE",
    optionName: "Size",
    defaultVariant: 1,
    variants: [
      variant("v_hffr_1", "FIN-HFFR-1.0", "1 sq mm", "Size", 1640, { mrp: 2050, stock: 25 }),
      variant("v_hffr_1_5", "FIN-HFFR-1.5", "1.5 sq mm", "Size", 2390, { mrp: 2990, stock: 30 }),
      variant("v_hffr_2_5", "FIN-HFFR-2.5", "2.5 sq mm", "Size", 3799, { mrp: 4750, stock: 14 }),
    ],
  },
  {
    id: "p_polycab_multicore",
    slug: "polycab-multi-core-power-cable",
    name: "Multi-core Power Cable",
    brandSlug: "polycab",
    modelNumber: "",
    categorySlug: "power-cables",
    unit: "METRE",
    unitLabel: "per metre",
    gstRateBp: GST_18,
    gallery: [photo("/images/sample/cables-black.jpg", "Black multi-core power cables")],
    highlights: ["Panel & machine wiring", "FR"],
    badges: [],
    published: true,
    publishedAt: "2026-10-05",
    homeRank: 7,
    summary: "Flexible copper multi-core cable for panels, machines and motor feeds.",
    description: ["Flexible multi-core copper cable cut to the length you need. Flame-retardant outer sheath for panel and machine wiring."],
    specs: [
      { name: "Cores", value: "3 core" },
      { name: "Conductor", value: "Flexible copper" },
      { name: "Sheath", value: "FR PVC" },
      { name: "Voltage grade", value: "1100 V" },
      { name: "Sold by", value: "Metre" },
    ],
    kind: "BUYABLE",
    optionName: "Size",
    defaultVariant: 0,
    variants: [
      variant("v_mc_2_5", "PLY-MC-2.5", "2.5 sq mm", "Size", 68, { stock: 900, low: 100 }),
      variant("v_mc_4", "PLY-MC-4", "4 sq mm", "Size", 106, { stock: 650, low: 100 }),
      variant("v_mc_6", "PLY-MC-6", "6 sq mm", "Size", 152, { stock: 420, low: 100 }),
    ],
  },
  {
    id: "p_polycab_armoured",
    slug: "polycab-armoured-power-cable",
    name: "Armoured Power Cable, aluminium",
    brandSlug: "polycab",
    modelNumber: "",
    categorySlug: "power-cables",
    unit: "METRE",
    unitLabel: "per metre",
    gstRateBp: GST_18,
    gallery: [photo("/images/sample/reels.jpg", "Cable drums", "50% 70%")],
    highlights: ["Aluminium · XLPE", "Armoured"],
    badges: [],
    published: true,
    publishedAt: "2026-11-12",
    summary: "Armoured cable for underground and outdoor feeders to panels and machines.",
    description: [
      "XLPE-insulated aluminium conductors with steel strip armour, for burying in trenches or running on cable trays between buildings.",
    ],
    specs: [
      { name: "Conductor", value: "Aluminium" },
      { name: "Insulation", value: "XLPE" },
      { name: "Armour", value: "Galvanised steel strip" },
      { name: "Voltage grade", value: "1.1 kV" },
      { name: "Sold by", value: "Metre" },
    ],
    kind: "BUYABLE",
    optionName: "Size",
    defaultVariant: 0,
    variants: [
      variant("v_arm_25", "PLY-ARM-3.5C-25", "3.5 core 25 sq mm", "Size", 245, { stock: 600, low: 100 }),
      variant("v_arm_50", "PLY-ARM-3.5C-50", "3.5 core 50 sq mm", "Size", 410, { stock: 300, low: 100 }),
    ],
  },
  {
    id: "p_finolex_solar",
    slug: "finolex-solar-dc-cable",
    name: "Solar DC Cable, tinned copper",
    brandSlug: "finolex",
    modelNumber: "",
    categorySlug: "solar-cables",
    unit: "METRE",
    unitLabel: "per metre",
    gstRateBp: GST_18,
    gallery: [placeholder("Solar DC cable", "sun")],
    highlights: ["Tinned copper", "UV resistant"],
    badges: [],
    published: true,
    publishedAt: "2026-12-12",
    summary: "UV-resistant DC cable for rooftop and ground-mounted solar plants.",
    description: ["Tinned copper conductors with an electron-beam cross-linked sheath that resists sunlight, heat and ozone on rooftops."],
    specs: [
      { name: "Conductor", value: "Tinned annealed copper" },
      { name: "Voltage", value: "1.5 kV DC" },
      { name: "Sheath", value: "UV-resistant, halogen-free" },
      { name: "Sold by", value: "Metre" },
    ],
    kind: "BUYABLE",
    optionName: "Size",
    defaultVariant: 0,
    variants: [
      variant("v_solar_4", "FIN-SOLAR-4", "4 sq mm", "Size", 62, { stock: 1200, low: 100 }),
      variant("v_solar_6", "FIN-SOLAR-6", "6 sq mm", "Size", 88, { stock: 800, low: 100 }),
    ],
  },

  /* ---------- Fans, ventilation, cooling ---------- */
  {
    id: "p_almonard_pac",
    slug: "almonard-pedestal-air-circulator",
    name: "Pedestal Air Circulator",
    brandSlug: "almonard",
    modelNumber: "APAC",
    categorySlug: "air-circulators",
    unit: "PIECE",
    unitLabel: "per piece",
    gstRateBp: GST_18,
    gallery: [photo("/images/sample/exhaust.jpg", "Industrial air circulator fan")],
    highlights: ["90° oscillation · 1440 rpm", "Al blades"],
    badges: [],
    published: true,
    publishedAt: "2026-10-22",
    homeRank: 4,
    summary: "Strong, wide airflow for workshops, loading bays and canteens.",
    description: [
      "Aluminium blades and a 1440 rpm motor push air across large floors. The head oscillates through 90° and the double ball bearings keep it running quietly through long shifts.",
    ],
    specs: [
      { name: "Sweep", value: "450 / 600 / 750 mm" },
      { name: "Power", value: "100 / 180 / 250 W" },
      { name: "Speed", value: "1440 rpm" },
      { name: "Oscillation", value: "90°" },
      { name: "Blades", value: "Aluminium" },
      { name: "Bearings", value: "Double ball bearing" },
    ],
    kind: "BUYABLE",
    optionName: "Sweep",
    defaultVariant: 1,
    variants: [
      variant("v_apac_450", "ALM-PAC-450", "450 mm", "Sweep", 6900, { mrp: 8200, stock: 12 }),
      variant("v_apac_600", "ALM-PAC-600", "600 mm", "Sweep", 7890, { mrp: 9490, stock: 18 }),
      variant("v_apac_750", "ALM-PAC-750", "750 mm", "Sweep", 9790, { mrp: 11700, stock: 4 }),
    ],
  },
  {
    id: "p_crompton_exhaust",
    slug: "crompton-industrial-exhaust-fan",
    name: "Industrial Exhaust Fan",
    brandSlug: "crompton",
    modelNumber: "",
    categorySlug: "exhaust-fans",
    unit: "PIECE",
    unitLabel: "per piece",
    gstRateBp: GST_18,
    gallery: [photo("/images/sample/fan-pedestal.jpg", "Row of industrial exhaust fans", "70% 40%")],
    highlights: ["Low noise · Energy efficient", "Wall mount"],
    badges: [],
    published: true,
    publishedAt: "2026-10-28",
    homeRank: 6,
    summary: "Pulls hot air and fumes out of sheds, kitchens and workshops.",
    description: ["A low-noise, energy-efficient exhaust fan for wall openings. Metal blades and a powder-coated frame handle dusty, warm air."],
    specs: [
      { name: "Sweep", value: "300 / 450 / 600 mm" },
      { name: "Speed", value: "1350 rpm" },
      { name: "Mounting", value: "Wall" },
      { name: "Blades", value: "Metal" },
    ],
    kind: "BUYABLE",
    optionName: "Sweep",
    defaultVariant: 1,
    variants: [
      variant("v_exh_300", "CRM-EXH-300", "300 mm", "Sweep", 2650, { mrp: 3100, stock: 30 }),
      variant("v_exh_450", "CRM-EXH-450", "450 mm", "Sweep", 3650, { mrp: 4300, stock: 21 }),
      variant("v_exh_600", "CRM-EXH-600", "600 mm", "Sweep", 5200, { mrp: 6100, stock: 7 }),
    ],
  },
  {
    id: "p_sv_cooler",
    slug: "siddhi-vinayak-industrial-air-cooler",
    name: "Industrial Air Cooler",
    brandSlug: "siddhi-vinayak",
    modelNumber: "",
    categorySlug: "air-coolers",
    unit: "PIECE",
    unitLabel: "per piece",
    gstRateBp: GST_18,
    gallery: [placeholder("Siddhi Vinayak industrial air cooler", "cooler")],
    highlights: ["High air throw", "Caster wheels"],
    badges: ["NEW"],
    published: true,
    publishedAt: "2026-12-18",
    summary: "Our own high-throw cooler for shop floors, warehouses and event halls.",
    description: [
      "Built by Siddhi Vinayak for hot Gujarat shop floors. A large tank and high air throw cool wide areas, and caster wheels let one person move it between bays.",
    ],
    specs: [
      { name: "Tank", value: "100 L / 150 L" },
      { name: "Air throw", value: "Up to 18 m" },
      { name: "Pads", value: "Honeycomb cooling pads" },
      { name: "Mobility", value: "Heavy-duty caster wheels" },
      { name: "Supply", value: "230 V AC" },
    ],
    kind: "BUYABLE",
    optionName: "Capacity",
    defaultVariant: 0,
    variants: [
      variant("v_cooler_100", "SV-COOL-100L", "100 L", "Capacity", 14490, { mrp: 17900, stock: 5 }),
      variant("v_cooler_150", "SV-COOL-150L", "150 L", "Capacity", 18900, { mrp: 22500, stock: 2 }),
    ],
  },

  /* ---------- Switchgear & panels ---------- */
  {
    id: "p_schneider_mcb",
    slug: "schneider-mcb-single-pole",
    name: "Miniature Circuit Breaker, single pole",
    brandSlug: "schneider-electric",
    modelNumber: "",
    categorySlug: "switchgear",
    unit: "PIECE",
    unitLabel: "per piece",
    gstRateBp: GST_18,
    gallery: [placeholder("Single pole miniature circuit breaker", "breaker")],
    highlights: ["C curve · 10 kA", "DIN rail"],
    badges: [],
    published: true,
    publishedAt: "2026-11-05",
    summary: "C-curve MCB for lighting and power circuits in DBs and panels.",
    description: ["A single pole C-curve MCB that trips on overloads and short circuits. Clips onto a standard 35 mm DIN rail."],
    specs: [
      { name: "Poles", value: "1" },
      { name: "Curve", value: "C" },
      { name: "Breaking capacity", value: "10 kA" },
      { name: "Mounting", value: "35 mm DIN rail" },
      { name: "Standard", value: "IS/IEC 60898-1" },
    ],
    kind: "BUYABLE",
    optionName: "Rating",
    defaultVariant: 0,
    variants: [
      variant("v_mcb_16", "SE-MCB-1P-C16", "16 A", "Rating", 245, { mrp: 310, stock: 150, low: 20 }),
      variant("v_mcb_32", "SE-MCB-1P-C32", "32 A", "Rating", 265, { mrp: 335, stock: 90, low: 20 }),
      variant("v_mcb_63", "SE-MCB-1P-C63", "63 A", "Rating", 420, { mrp: 540, stock: 12, low: 20 }),
    ],
  },
  {
    id: "p_schneider_db",
    slug: "schneider-three-phase-distribution-board",
    name: "Three-phase Distribution Board",
    brandSlug: "schneider-electric",
    modelNumber: "",
    categorySlug: "distribution-boards",
    unit: "PIECE",
    unitLabel: "per piece",
    gstRateBp: GST_18,
    gallery: [placeholder("Three-phase distribution board", "panel")],
    highlights: ["Double door · IP43", "TPN"],
    badges: [],
    published: true,
    publishedAt: "2026-11-08",
    summary: "TPN distribution board for factories, offices and shops.",
    description: ["A double-door TPN board with a separate incomer section. Powder-coated steel and an IP43 rating for indoor plant rooms."],
    specs: [
      { name: "Type", value: "TPN, double door" },
      { name: "Ingress protection", value: "IP43" },
      { name: "Body", value: "Powder-coated CRCA steel" },
      { name: "Busbar", value: "Copper, 100 A" },
    ],
    kind: "BUYABLE",
    optionName: "Ways",
    defaultVariant: 1,
    variants: [
      variant("v_db_4", "SE-DB-TPN-4W", "4-way", "Ways", 4290, { mrp: 5290, stock: 8 }),
      variant("v_db_8", "SE-DB-TPN-8W", "8-way", "Ways", 6190, { mrp: 7700, stock: 10 }),
      variant("v_db_12", "SE-DB-TPN-12W", "12-way", "Ways", 8450, { mrp: 10490, stock: 4 }),
    ],
  },
  {
    id: "p_sv_panels",
    slug: "starter-and-distribution-panels",
    name: "Starter & Distribution Panels",
    brandSlug: "siddhi-vinayak",
    modelNumber: "",
    categorySlug: "starter-panels",
    unit: "SET",
    unitLabel: "per panel",
    gstRateBp: GST_18,
    gallery: [
      photo("/images/sample/panel-a.jpg", "Electrical distribution panel with breakers"),
      photo("/images/sample/panel-room.jpg", "Room of LT electrical panels", "50% 40%"),
    ],
    highlights: ["Designed for your load", "Installed by us"],
    badges: ["MADE_TO_ORDER"],
    published: true,
    publishedAt: "2026-09-15",
    homeRank: 8,
    summary: "Starter panels and distribution boards designed for your motors and loads.",
    description: [
      "Tell us your motors and loads; our engineers draw the panel, build it in our workshop and install it at your site. DOL, star-delta and soft-starter panels are available.",
      "Every panel is tested before dispatch and comes with a wiring diagram.",
    ],
    specs: [
      { name: "Types", value: "DOL, star-delta, soft starter, DB" },
      { name: "Enclosure", value: "Powder-coated CRCA steel" },
      { name: "Testing", value: "Before dispatch" },
      { name: "Installation", value: "By our team" },
      { name: "Lead time", value: "Usually 7–10 days" },
    ],
    kind: "QUOTE",
    quoteTypes: ["Starter", "DB", "LT panel"],
    leadTime: "Usually 7–10 days",
    quoteNote: "Site visit and drawing included",
  },
  {
    id: "p_sv_lt_ht",
    slug: "lt-ht-control-panels",
    name: "LT / HT Control Panels",
    brandSlug: "siddhi-vinayak",
    modelNumber: "",
    categorySlug: "lt-ht-panels",
    unit: "SET",
    unitLabel: "per panel",
    gstRateBp: GST_18,
    gallery: [photo("/images/sample/panel-room.jpg", "Room of LT electrical panels", "50% 40%")],
    highlights: ["Designed to your drawing", "Tested before dispatch"],
    badges: ["MADE_TO_ORDER"],
    published: true,
    publishedAt: "2026-09-20",
    summary: "PCC, MCC and HT panels for plants, built and commissioned by our team.",
    description: [
      "Power control and motor control centres, built to your single-line diagram. We handle design, fabrication, testing, installation and liaisoning for approvals.",
    ],
    specs: [
      { name: "Types", value: "PCC, MCC, APFC, HT panels" },
      { name: "Voltage", value: "415 V LT, 11 kV HT" },
      { name: "Testing", value: "Routine tests before dispatch" },
      { name: "Lead time", value: "Usually 3–4 weeks" },
    ],
    kind: "QUOTE",
    quoteTypes: ["LT panel", "HT panel", "PCC", "MCC"],
    leadTime: "Usually 3–4 weeks",
    quoteNote: "Site survey and drawing included",
  },
];
