"use client";

import { createContext, use, useMemo } from "react";

import type { Catalogue, Product, ProductPage } from "@/data/store";

import type { Shelves } from "./catalogue";

/** `ready` is false until the API has answered: then there are no products yet, which isn't the same as an empty shop. */
type Value = Omit<Catalogue, "company"> & { company?: Catalogue["company"]; ready: boolean; product: (slug: string) => Product | undefined; page: (slug: string) => ProductPage | undefined };
const Context = createContext<Value | null>(null);

/** Hands the catalogue to every client component below it. */
export function CatalogueProvider({ shelves, children }: { shelves: Shelves | null; children: React.ReactNode }) {
  const value = useMemo((): Value => {
    if (!shelves) return { products: [], categories: [], hero: null, ready: false, product: () => undefined, page: () => undefined };
    const page = (slug: string) => shelves.pages.get(slug);
    return { ...shelves.catalogue, ready: true, product: page, page };
  }, [shelves]);
  return <Context value={value}>{children}</Context>;
}

export function useCatalogue() {
  const value = use(Context);
  if (!value) throw new Error("useCatalogue needs the CatalogueProvider of components/site-frame.tsx.");
  return value;
}
