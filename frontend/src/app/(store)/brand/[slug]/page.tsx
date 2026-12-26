import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { SITE_ORIGIN } from "@/lib/site";
import { getAllBrandSlugs, getBrand } from "@/server/services/catalog.service";
import { ListingHeader } from "@/components/store/listing/listing-header";
import { ListingResults, ListingSkeleton } from "@/components/store/listing/listing-results";

export async function generateStaticParams() {
  return (await getAllBrandSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/brand/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const brand = await getBrand(slug);
  if (!brand) return { title: "Brand not found" };
  return {
    title: `${brand.name} products`,
    description: `Genuine ${brand.name} products with GST invoice. ${brand.about ?? ""}`.trim(),
    alternates: { canonical: `/brand/${brand.slug}` },
  };
}

/**
 * Unknown slugs must answer with a real 404, which only works when notFound()
 * runs before the response starts streaming, so this page waits for its slug
 * (known slugs are prerendered, so they still load fast).
 */
export const instant = false;

export default async function BrandPage({ params, searchParams }: PageProps<"/brand/[slug]">) {
  const { slug } = await params;
  const brand = await getBrand(slug);
  if (!brand) notFound();
  return (
    <>
      <ListingHeader
        crumbs={[
          { href: "/", label: "Home" },
          { href: "/#brands", label: "Brands" },
          { href: `/brand/${brand.slug}`, label: brand.name },
        ]}
        origin={SITE_ORIGIN}
        eyebrow="Brand"
        title={brand.name}
        blurb={brand.about ?? `Genuine ${brand.name} stock with GST invoice.`}
      />
      <section aria-label={`${brand.name} products`} className="page-wrap pb-20">
        <Suspense fallback={<ListingSkeleton />}>
          <ListingResults
            scope={{ kind: "brand", slug: brand.slug }}
            basePath={`/brand/${brand.slug}`}
            searchParams={searchParams}
            defaultView="grid"
          />
        </Suspense>
      </section>
    </>
  );
}
