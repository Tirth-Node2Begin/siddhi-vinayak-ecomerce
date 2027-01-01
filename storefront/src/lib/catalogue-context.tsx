"use client";

import { createContext, use, useMemo } from "react";

import type { Catalogue, Product } from "@/data/store";

type Value = Catalogue & { product: (slug: string) => Product | undefined };
const Context = createContext<Value | null>(null);

/** Hands the catalogue that the layout read to every client component below it. */
export function CatalogueProvider({ catalogue, children }: { catalogue: Catalogue; children: React.ReactNode }) {
  const value = useMemo(() => {
    const bySlug = new Map(catalogue.products.map((p) => [p.id, p]));
    return { ...catalogue, product: (slug: string) => bySlug.get(slug) };
  }, [catalogue]);
  return <Context value={value}>{children}</Context>;
}

export function useCatalogue() {
  const value = use(Context);
  if (!value) throw new Error("useCatalogue needs the CatalogueProvider of (site)/layout.tsx.");
  return value;
}
