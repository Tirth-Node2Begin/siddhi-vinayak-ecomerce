import { Cable, CircuitBoard, Lightbulb, type LucideIcon, UtilityPole } from "lucide-react";

/**
 * The catalogue's shapes and the few texts that are not in the CRM yet.
 * Products, categories and the company's details come from the website API: see lib/catalogue.ts.
 */

/** As the CRM's units (frontend/src/shared/constants.ts). */
export type Unit = "PIECE" | "METRE" | "COIL" | "SET";
const UNIT_NAMES: Record<Unit, [one: string, more: string]> = { PIECE: ["piece", "pieces"], METRE: ["m", "m"], COIL: ["coil", "coils"], SET: ["set", "sets"] };
export const unitName = (qty: number, unit: Unit) => UNIT_NAMES[unit][qty === 1 ? 0 : 1];
/** "× 2", "50 m" or "2 coils". Orders from before the CRM catalogue can hold a unit that is not in the list. */
export const amount = (qty: number, unit?: Unit) => (!unit || unit === "PIECE" || !UNIT_NAMES[unit] ? `× ${qty}` : `${qty} ${unitName(qty, unit)}`);
/** The lengths offered as buttons for cable sold by the metre. Any other length can be typed. */
export const LENGTHS = [10, 25, 50, 100];

/** Prices are in rupees and already as buyers see them. A product sold by quote has no price. `metres` is the length of one coil. */
export type Variant = { id: string; sku: string; label: string; options: Record<string, string>; price?: number; mrp?: number; stock: number; low: number; metres?: number };
/** What the buyer picks. `swatches` turns the values into colour dots. */
export type Option = { name: string; values: string[]; swatches?: string[] };

export type Product = {
  /** The slug, as in the address /product/… */
  id: string;
  uuid: string;
  /** The top-level category's slug. */
  category: string;
  brand?: string;
  name: string;
  model?: string;
  /** The one line shown on cards. */
  line: string;
  text: string;
  image: string;
  unit: Unit;
  /** No price and no cart: the buyer sends an enquiry. */
  quote: boolean;
  leadTime?: string;
  /** "Incl. GST" or "Plus 18% GST". */
  tax: string;
  publishedAt: string;
  /** These come first on the home page. The CRM has no switch for it yet. */
  featured: boolean;
  options: Option[];
  variants: Variant[];
  specs: [string, string][];
};
/** The parts only the product page shows. They stay out of the copy every page sends to the browser. */
export type ProductPage = Product & { about: string[]; gallery: { src: string; alt: string }[]; datasheet?: string };

export type Category = { slug: string; name: string; blurb: string; image: string };
export type Company = { name: string; phone: string; email: string; address: string };
/** The product at the top of the home page, and why it is there. Staff choose the rule in the CRM under Settings, Website. */
export type HeroPick = { slug: string; reason: "NEWEST" | "BEST_SELLER_DAY" | "BEST_SELLER_WEEK" | "BEST_SELLER_MONTH" | "BEST_SELLER" };
export type Catalogue = { categories: Category[]; products: Product[]; hero: HeroPick | null; company: Company };

/** Shown next to a product's name in the cart. Nothing when there is only one to choose. */
export const variantLabel = (p: Product, v: Variant) => (p.variants.length > 1 ? v.label : "");
/** With no other choice it would be a mystery what "Add" adds, so these open the options first. */
export const hasChoices = (p: Product) => p.quote || p.variants.length > 1;
export const isLow = (v: Variant) => v.stock <= v.low;
/** A product sold by quote is made or ordered for the buyer, so it is never sold out. */
export const isSoldOut = (p: Product) => !p.quote && p.variants.every((v) => v.stock <= 0);
/** The size whose price a card shows: the cheapest one that can be bought now. `varies` says that others cost more. */
export function cheapest(p: Product) {
  const inStock = p.variants.filter((v) => v.stock > 0);
  const sizes = inStock.length ? inStock : p.variants;
  const variant = sizes.reduce((a, b) => ((b.price ?? 0) < (a.price ?? 0) ? b : a));
  return { variant, varies: sizes.some((v) => v.price !== variant.price) };
}

/** No CRM screen for these yet (docs/website-crm-integration-plan.md, phase 2b). */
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

export const LINKS = {
  map: "https://www.google.com/maps/search/?api=1&query=Siddhi+Vinayak+Power+Solutions,+Palsana",
  instagram: "https://www.instagram.com/siddhi_vinayak_power_solutions/",
};
