import "server-only";
import { getCatalogue } from "@/server/catalog/catalogue";

import type { PriceDisplayMode } from "@/shared/types/catalog";

/** The public part of the settings table (database.md §6). */
export type PublicSettings = {
  company: {
    legalName: string;
    shortName: string;
    tagline: string;
    supportLine: string;
    phone: string;
    whatsapp: string;
    email: string;
    address: { line1: string; line2: string; city: string; state: string; pincode: string };
  };
  pricing: { customerDisplay: PriceDisplayMode; retailerDisplay: PriceDisplayMode };
};

/** Seed defaults (database.md §10 step 4). Read from the settings table later. */
const DEFAULTS: PublicSettings = {
  company: {
    legalName: "Siddhi Vinayak Power Solutions Pvt. Ltd.",
    shortName: "Siddhi Vinayak",
    tagline: "Powering Industries Efficiently!",
    supportLine: "24/7 Industrial Power Solutions",
    phone: "+919998320254",
    whatsapp: "+919998320254",
    email: "info@siddhivinayak.cloud",
    address: {
      line1: "Shop No. 7, First Floor, Shreeji Aastha Complex",
      line2: "Palsana–Bardoli Road, Palsana",
      city: "Surat",
      state: "Gujarat",
      pincode: "394315",
    },
  },
  pricing: { customerDisplay: "INCL_GST", retailerDisplay: "PLUS_GST" },
};

export async function getPublicSettings(): Promise<PublicSettings> {
  const { customerDisplay } = await getCatalogue();
  return { ...DEFAULTS, pricing: { ...DEFAULTS.pricing, customerDisplay } };
}
