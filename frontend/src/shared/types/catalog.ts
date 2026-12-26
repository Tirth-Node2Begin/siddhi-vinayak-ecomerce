/**
 * Store-facing shapes. These are produced on the server for ONE viewer
 * (toViewerProduct) and are the only catalogue shapes that may reach the
 * browser. They never carry both buyer prices, or any cost price.
 */

export type PriceDisplayMode = "INCL_GST" | "PLUS_GST";

/** What PriceBlock receives (frontend.md §6.4). */
export type ViewerPrice = {
  /** The number shown in large type. */
  amountPaise: number;
  displayMode: PriceDisplayMode;
  gstRateBp: number;
  /** Only when higher than the customer price, in the same display mode. */
  mrpPaise?: number;
  /** Only for approved retailers: the customer price, for comparison. */
  retailComparePaise?: number;
  unitLabel: string;
  isTradePrice: boolean;
};

export type StockState =
  | { state: "IN_STOCK" }
  | { state: "LOW_STOCK"; available: number }
  | { state: "OUT_OF_STOCK" };

export type ViewerVariant = {
  id: string;
  sku: string;
  /** Short label for chips: "70 W", "600 mm", "Red". */
  label: string;
  options: Record<string, string>;
  /** Colour for swatches (cables), when the option is a colour. */
  swatch?: string;
  price: ViewerPrice;
  stock: StockState;
};

export type ProductBadge = "BESTSELLER" | "NEW" | "MADE_TO_ORDER";

/** A real photo (categories, hero, products that have one). */
export type Photo = {
  src: string;
  alt: string;
  /** CSS object-position for the crop, e.g. "30% 50%". */
  position?: string;
};

/** Icon shown on the "photo coming soon" tile until the client sends a photo. */
export type PlaceholderKind = "light" | "sensor" | "cable" | "sun" | "fan" | "cooler" | "breaker" | "panel";

export type ProductImage = Photo | { src: null; alt: string; placeholder: PlaceholderKind; position?: undefined };

type ViewerProductBase = {
  id: string;
  slug: string;
  name: string;
  brand: { name: string; slug: string };
  modelNumber: string;
  category: { name: string; slug: string; parentSlug: string };
  image: ProductImage;
  /** Short spec facts for the dark strip on cards. */
  highlights: [string, string?];
  badges: ProductBadge[];
};

/** A product that can be added to the cart. */
export type ViewerBuyableProduct = ViewerProductBase & {
  kind: "BUYABLE";
  /** Name of the dimension the variants differ by ("Wattage", "Colour"). */
  optionName: string;
  variants: ViewerVariant[];
  /** Index of the variant shown first on cards. */
  defaultVariant: number;
  /** Extra line under the price, e.g. "min. 10 m". */
  priceNote?: string;
};

/** Made-to-order item (panels): quoted, never sold from the cart (info.md Q3). */
export type ViewerQuoteProduct = ViewerProductBase & {
  kind: "QUOTE";
  quoteTypes: string[];
  leadTime: string;
  quoteNote: string;
};

export type ViewerProduct = ViewerBuyableProduct | ViewerQuoteProduct;

export type CategoryNode = {
  slug: string;
  name: string;
  blurb: string;
  image?: Photo;
  children: { slug: string; name: string; blurb: string }[];
};

export type BrandSummary = { slug: string; name: string };

export type ProductSpec = { name: string; value: string };

/** Everything the product page needs, priced for ONE viewer. */
export type ViewerProductDetail = ViewerProduct & {
  gallery: ProductImage[];
  summary: string;
  description: string[];
  specs: ProductSpec[];
  unitLabel: string;
};

export type FacetValue = { value: string; label: string; count: number; selected: boolean };

export type ListingFacets = {
  categories: FacetValue[];
  brands: FacetValue[];
  options: { name: string; values: FacetValue[] }[];
  /** Price range (display paise) across the matching products, for this viewer. */
  price: { min: number; max: number } | null;
};

export type ListingResult = {
  items: ViewerProduct[];
  total: number;
  page: number;
  pageSize: number;
  pageCount: number;
  facets: ListingFacets;
};

/** Written out, because `next typegen` only knows the pages of the build, and the shop pages are page.dev.tsx. */
export type SlugPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
