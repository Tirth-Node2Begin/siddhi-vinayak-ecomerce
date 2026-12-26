/**
 * Home-page marketing copy. Static for now; the CRM may manage it later.
 * Product facts here (IP66, 120° beam, model names) come from the client's
 * Instagram posts (info.md §1.1).
 */

export type HeroSlide = {
  id: string;
  label: string;
  kicker: string;
  title: string;
  text: string;
  image: { src: string; alt: string; position?: string };
  specs: { icon: "drop" | "beam" | "bolt" | "gauge" | "grid" | "tower"; text: string }[];
  primary: { href: string; label: string; tone: "action" | "white" };
  secondary?: { href: string; label: string };
};

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: "industrial-lighting",
    label: "Industrial lighting",
    kicker: "Industrial lighting",
    title: "Light every shift, every corner.",
    text: "High-bay, flood and street lighting for factories and warehouses across the Surat belt.",
    image: { src: "/images/sample/warehouse-b.jpg", alt: "Warehouse lit by LED high-bay lights" },
    specs: [
      { icon: "drop", text: "IP66 rated" },
      { icon: "beam", text: "120° beam" },
      { icon: "bolt", text: "20–200 W" },
    ],
    primary: { href: "/category/lighting", label: "Shop lighting", tone: "action" },
    secondary: { href: "/signup/retailer", label: "Get a bulk quote" },
  },
  {
    id: "street-lights",
    label: "Street lights",
    kicker: "LED street lights",
    title: "Roads, campuses and plant gates, lit right.",
    text: "RAW CRS70 and DESIRE CRS100 street lights, die-cast and weather-sealed.",
    image: { src: "/images/sample/street-road.jpg", alt: "Road at night lit by LED street lights" },
    specs: [
      { icon: "drop", text: "IP66" },
      { icon: "bolt", text: "70–100 W" },
      { icon: "gauge", text: "5700 K daylight" },
    ],
    primary: { href: "/category/street-lights", label: "Shop street lights", tone: "action" },
    secondary: { href: "/signup/retailer", label: "Bulk orders for contractors" },
  },
  {
    id: "panels",
    label: "Panels",
    kicker: "Built to order",
    title: "LT panels and starters, made for your plant.",
    text: "Distribution boards, starter panels and LT/HT panels, designed, built and installed by our team.",
    image: { src: "/images/sample/panel-room.jpg", alt: "Room of LT electrical panels" },
    specs: [
      { icon: "grid", text: "Starter panels" },
      { icon: "grid", text: "Distribution boards" },
      { icon: "tower", text: "LT / HT panels" },
    ],
    primary: { href: "/#services", label: "See our services", tone: "white" },
    secondary: { href: "/category/switchgear-panels", label: "Browse panels" },
  },
];

export const TRUST_POINTS = [
  { icon: "doc", title: "GST invoice", text: "On every order, with your GSTIN" },
  { icon: "shield", title: "Genuine brands", text: "Finolex, Schneider, Crompton & more" },
  { icon: "truck", title: "Fast dispatch", text: "Own vehicle across the Surat belt" },
  { icon: "lock", title: "Secure payment", text: "UPI, cards and net banking" },
  { icon: "headset", title: "24/7 support", text: "Engineers available day and night" },
] as const;

export const SERVICES = [
  { icon: "tower", title: "11 kV switchyards & substations", text: "HT/EHT erection and maintenance" },
  { icon: "bolt", title: "Transformer installation & testing", text: "Including oil filtration" },
  { icon: "grid", title: "LT / HT panel installation", text: "Starters, DBs and control panels" },
  { icon: "cable", title: "Cable laying, termination & jointing", text: "For plants and campuses" },
  { icon: "earth", title: "Earthing systems", text: "Design, installation and pit testing" },
  { icon: "doc", title: "Liaisoning & consulting", text: "Approvals and electrical planning" },
] as const;

export const MAINTENANCE_PACKAGE = {
  title: "Transformer & switchgear care",
  points: [
    "Oil filtration for 315–800 kVA transformers (11 kV / 415 V)",
    "Testing of 9 earthing pits",
    "VCB and ACB servicing",
  ],
  pricePaise: 7599900,
};
