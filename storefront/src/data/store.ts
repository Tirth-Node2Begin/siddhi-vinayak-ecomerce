import { Cable, CircuitBoard, Lightbulb, type LucideIcon, UtilityPole } from "lucide-react";

/**
 * Content for the showcase site. Facts come from docs/info.md 1.1 (the client's own posts).
 * Photos are free Unsplash placeholders until the client sends real ones (info.md Q11).
 */
export type Category = { slug: string; name: string; blurb: string; image: string; position?: string };

export const CATEGORIES: Category[] = [
  { slug: "lighting", name: "Lighting", blurb: "Street lights, flood lights and motion sensors", image: "/images/street-road.jpg", position: "50% 30%" },
  { slug: "wires", name: "Wires & cables", blurb: "House, panel, industrial and solar", image: "/images/reels.jpg", position: "50% 62%" },
  { slug: "panels", name: "Panels & distribution", blurb: "Starter, distribution and LT/HT panels", image: "/images/panel-a.jpg" },
  { slug: "fans", name: "Fans & ventilation", blurb: "Air circulators and exhaust fans", image: "/images/fan-wall.jpg" },
  { slug: "cooling", name: "Cooling", blurb: "Our own industrial air cooler", image: "/images/warehouse-a.jpg" },
];

/** `facts` says what changes with each value. `swatches` turns the values into colour dots. */
export type Option = { name: string; values: string[]; facts?: string[]; swatches?: string[] };

/** Wire is sold in coils and cable by the metre. Everything else is counted in pieces. */
export type Unit = "coil" | "m";
const COIL = 90;
/** The lengths offered as buttons, as quantities: 1 coil is 90 m. Any other length can be typed. */
export const LENGTHS: Record<Unit, number[]> = { coil: [1, 2, 3, 5], m: [10, 25, 50, 100] };
export const metres = (qty: number, unit: Unit) => `${unit === "coil" ? qty * COIL : qty} m`;
export const unitName = (qty: number, unit: Unit) => (unit === "m" ? "m" : qty === 1 ? "coil" : "coils");
/** "× 2", "50 m" or "2 coils, 180 m". */
export const amount = (qty: number, unit?: Unit) => (!unit ? `× ${qty}` : unit === "m" ? metres(qty, unit) : `${qty} ${unitName(qty, unit)}, ${metres(qty, unit)}`);

const COLOURS: Option = { name: "Colour", values: ["Red", "Black", "Blue", "Yellow", "Green"], swatches: ["#C8102E", "#1C1C1C", "#1D4F91", "#E8B500", "#1F8A4C"] };

export type Product = {
  id: string;
  category: string;
  brand?: string;
  name: string;
  /** The one line shown on cards. */
  line: string;
  text: string;
  image: string;
  position?: string;
  /** Extra photos for the product page. The first photo is `image`. */
  more?: string[];
  /**
   * What the buyer picks. Values follow frontend/src/server/catalog/sample-data.ts.
   * Only the fan's sweep and the wire types come from the client; the rest still need confirming (info.md Q11).
   */
  options?: Option[];
  unit?: Unit;
  madeToOrder?: boolean;
  specs: [string, string][];
};

/** Add new products at the end: the home page shows the last eight, newest first. */
export const PRODUCTS: Product[] = [
  {
    id: "crs70",
    category: "lighting",
    brand: "RAW",
    name: "LED street light CRS70",
    line: "IP66, 120° beam",
    text: "Pole-mounted street light for roads, yards and boundary walls.",
    image: "/images/street-head.jpg",
    more: ["/images/street-dusk.jpg", "/images/street-road.jpg"],
    options: [{ name: "Wattage", values: ["70 W", "100 W"] }],
    specs: [["Model", "CRS70"], ["Protection", "IP66"], ["Beam", "120°"]],
  },
  {
    id: "crs100",
    category: "lighting",
    brand: "DESIRE",
    name: "LED street light CRS100",
    line: "IP66, 120° beam",
    text: "Pole-mounted street light from the DESIRE line, with the same wide beam and sealing.",
    image: "/images/street-dusk.jpg",
    position: "50% 60%",
    more: ["/images/street-head.jpg", "/images/street-road.jpg"],
    options: [{ name: "Wattage", values: ["100 W", "120 W"] }],
    specs: [["Model", "CRS100"], ["Protection", "IP66"], ["Beam", "120°"]],
  },
  {
    id: "crf60a",
    category: "lighting",
    brand: "AGNI",
    name: "LED flood light CRF60/A",
    line: "IP66, aluminium body",
    text: "Flood light for loading bays, open yards and building fronts.",
    image: "/images/flood.jpg",
    position: "0% 40%",
    options: [{ name: "Wattage", values: ["100 W", "150 W", "200 W"] }],
    specs: [["Model", "CRF60/A"], ["Protection", "IP66"], ["Beam", "120°"], ["Body", "Aluminium"], ["Cover", "Polycarbonate"]],
  },
  {
    id: "motion-sensor",
    category: "lighting",
    name: "Microwave motion sensor",
    line: "Senses 1–8 m",
    text: "Switches lights on when someone walks in. For warehouses, corridors, staircases and restrooms.",
    image: "/images/motion-sensor.jpg",
    position: "50% 60%",
    more: ["/images/warehouse-a.jpg"],
    specs: [["Range", "1–8 m"], ["Light stays on", "10 s to 12 min"], ["Light level", "3–2000 lux"]],
  },
  {
    id: "house-wire",
    category: "wires",
    brand: "Finolex",
    name: "House wire",
    line: "FR, FR-LSH and HFFR",
    text: "Wire for lighting and power points in homes, offices and shops.",
    image: "/images/wires-colour.jpg",
    more: ["/images/reels.jpg"],
    options: [{ name: "Type", values: ["FR", "FR-LSH", "HFFR"] }, { name: "Size", values: ["1 sq mm", "1.5 sq mm", "2.5 sq mm"] }, COLOURS],
    unit: "coil",
    specs: [["For", "House wiring"], ["Sold in", "90 m coils"]],
  },
  {
    id: "panel-wire",
    category: "wires",
    brand: "Finolex",
    name: "Panel wire",
    line: "For panel builders",
    text: "Wire for the inside of control and distribution panels.",
    image: "/images/panel-dark.jpg",
    more: ["/images/panel-a.jpg", "/images/wires-colour.jpg"],
    options: [{ name: "Size", values: ["2.5 sq mm", "4 sq mm", "6 sq mm"] }, COLOURS],
    unit: "m",
    specs: [["For", "Panel wiring"], ["Sold by", "The metre"]],
  },
  {
    id: "industrial-cable",
    category: "wires",
    brand: "Finolex",
    name: "Industrial cable",
    line: "For machines and plant",
    text: "Cable for machines, feeders and plant wiring.",
    image: "/images/cables-black.jpg",
    more: ["/images/reels.jpg", "/images/workshop.jpg"],
    options: [{ name: "Size", values: ["3.5 core 25 sq mm", "3.5 core 50 sq mm"] }],
    unit: "m",
    specs: [["For", "Industrial wiring"], ["Sold by", "The metre"]],
  },
  {
    id: "solar-cable",
    category: "wires",
    brand: "Finolex",
    name: "Solar cable",
    line: "For solar plants",
    text: "Cable for wiring up solar panels.",
    image: "/images/solar.jpg",
    more: ["/images/reels.jpg"],
    options: [{ name: "Size", values: ["4 sq mm", "6 sq mm"] }],
    unit: "m",
    specs: [["For", "Solar wiring"], ["Sold by", "The metre"]],
  },
  {
    id: "distribution-cabinet",
    category: "panels",
    name: "Distribution cabinet",
    line: "Three phase",
    text: "Three-phase cabinet that splits the incoming supply between your circuits.",
    image: "/images/panel-a.jpg",
    madeToOrder: true,
    more: ["/images/panel-dark.jpg", "/images/panel-room.jpg"],
    options: [{ name: "Ways", values: ["4-way", "8-way", "12-way"] }],
    specs: [["Supply", "Three phase"], ["Made", "To order"]],
  },
  {
    id: "starter-panel",
    category: "panels",
    name: "Starter panel",
    line: "For motors",
    text: "Starts, stops and protects the motors on your machines.",
    image: "/images/breakers-test.jpg",
    madeToOrder: true,
    more: ["/images/panel-a.jpg"],
    options: [{ name: "Type", values: ["DOL", "Star-delta", "Soft starter"] }],
    specs: [["For", "Motors"], ["Made", "To order"]],
  },
  {
    id: "lt-ht-panel",
    category: "panels",
    name: "LT and HT panels",
    line: "Low and high tension",
    text: "Main panels for the plant's incoming supply. Our team can also install them.",
    image: "/images/panel-room.jpg",
    position: "50% 45%",
    madeToOrder: true,
    more: ["/images/substation.jpg", "/images/panel-a.jpg"],
    options: [{ name: "Type", values: ["LT", "HT", "PCC", "MCC"] }],
    specs: [["Voltage", "LT and HT"], ["Made", "To order"], ["Installation", "Available"]],
  },
  {
    id: "air-circulator",
    category: "fans",
    brand: "Almonard",
    name: "Pedestal air circulator",
    line: "1440 rpm, 90° swing",
    text: "Heavy pedestal fan for shop floors, in three sizes.",
    image: "/images/fan-workplace.jpg",
    position: "100% 60%",
    more: ["/images/workshop.jpg"],
    options: [{ name: "Sweep", values: ["450 mm", "600 mm", "750 mm"], facts: ["100 W", "180 W", "250 W"] }],
    specs: [["Sweep", "450, 600, 750 mm"], ["Power", "100, 180, 250 W"], ["Speed", "1440 rpm"], ["Swing", "90°"], ["Blades", "Aluminium"], ["Bearings", "Double ball"]],
  },
  {
    id: "exhaust-fan",
    category: "fans",
    name: "Industrial exhaust fan",
    line: "Low noise",
    text: "Pulls hot and stale air out of industrial buildings.",
    image: "/images/exhaust.jpg",
    more: ["/images/fan-wall.jpg", "/images/workshop.jpg"],
    options: [{ name: "Sweep", values: ["300 mm", "450 mm", "600 mm"] }],
    specs: [["Noise", "Low"], ["Power use", "Energy efficient"]],
  },
  {
    id: "air-cooler",
    category: "cooling",
    brand: "Siddhi Vinayak",
    name: "Industrial air cooler",
    line: "High air throw, on wheels",
    text: "Our own cooler, sold under our own name. Roll it to wherever people are working.",
    image: "/images/warehouse-b.jpg",
    position: "50% 20%",
    more: ["/images/warehouse-a.jpg", "/images/workshop.jpg"],
    options: [{ name: "Tank", values: ["100 L", "150 L"] }],
    specs: [["Air throw", "High"], ["Moves on", "Caster wheels"]],
  },
];

/** From the delivery-truck graphic and posts. The client still has to confirm the list (info.md Q11). */
export const BRANDS = ["Schneider Electric", "Polycab", "Finolex", "Philips", "Crompton", "Yaskawa", "Almonard", "Bharat Bijlee", "3M", "Secure"];

export type Service = { id: string; name: string; icon: LucideIcon; text: string; image: string; position?: string };

export const SERVICES: Service[] = [
  {
    id: "transformers",
    name: "Switchyards & transformers",
    icon: UtilityPole,
    text: "11 kV switchyards, HT and EHT substation erection and maintenance, and transformer installation, testing and oil filtration.",
    image: "/images/substation.jpg",
  },
  {
    id: "panel-installation",
    name: "Panel installation",
    icon: CircuitBoard,
    text: "LT and HT panels put in place, wired and connected, along with the wiring for your industrial machines.",
    image: "/images/panel-dark.jpg",
  },
  {
    id: "cabling",
    name: "Cabling & earthing",
    icon: Cable,
    text: "Cable laying, termination and jointing, with complete earthing systems for the plant.",
    image: "/images/cables-black.jpg",
  },
  {
    id: "street-light-work",
    name: "Street lights & liaisoning",
    icon: Lightbulb,
    text: "Street-light poles installed and maintained, plus electrical liaisoning and consulting.",
    image: "/images/street-dusk.jpg",
    position: "50% 70%",
  },
];

export const COMPANY = {
  phone: "+91 99983 20254",
  email: "info@siddhivinayak.cloud",
  address: "Shop No. 7, First Floor, Shreeji Aastha Complex, Palsana–Bardoli Road, Palsana, Surat, Gujarat 394315",
  map: "https://www.google.com/maps/search/?api=1&query=Siddhi+Vinayak+Power+Solutions,+Palsana",
  instagram: "https://www.instagram.com/siddhi_vinayak_power_solutions/",
};
