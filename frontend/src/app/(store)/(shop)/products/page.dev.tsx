import { Suspense } from "react";
import type { Metadata } from "next";

import { SITE_ORIGIN } from "@/lib/site";
import type { SlugPageProps } from "@/shared/types/catalog";
import { ListingHeader } from "@/components/store/listing/listing-header";
import { ListingResults, ListingSkeleton } from "@/components/store/listing/listing-results";

export const metadata: Metadata = {
  title: "All products",
  description: "Industrial lighting, wires and cables, fans, coolers, switchgear and panels. GST invoice on every order.",
  alternates: { canonical: "/products" },
};

export default function ProductsPage({ searchParams }: Pick<SlugPageProps, "searchParams">) {
  return (
    <>
      <ListingHeader
        crumbs={[
          { href: "/", label: "Home" },
          { href: "/products", label: "All products" },
        ]}
        origin={SITE_ORIGIN}
        title="All products"
        blurb="Everything we stock for plants, contractors and panel builders."
      />
      <section aria-label="Products" className="page-wrap pb-20">
        <Suspense fallback={<ListingSkeleton />}>
          <ListingResults scope={{ kind: "all" }} basePath="/products" searchParams={searchParams} defaultView="grid" />
        </Suspense>
      </section>
    </>
  );
}
