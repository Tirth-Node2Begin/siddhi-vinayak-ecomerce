import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FileText, ShieldCheck, Truck } from "lucide-react";

import { SITE_ORIGIN } from "@/lib/site";
import { VISITOR } from "@/server/auth/viewer";
import { getAllProductSlugs, getCategory, getProductDetail } from "@/server/services/catalog.service";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { Gallery } from "@/components/store/product/gallery";
import { SpecTable } from "@/components/store/product/spec-table";
import { BuyBoxSection, BuyBoxSkeleton } from "@/components/store/product/buy-box-section";
import { RelatedProducts } from "@/components/store/product/related-products";

export async function generateStaticParams() {
  return (await getAllProductSlugs()).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductDetail(slug, VISITOR);
  if (!product) return { title: "Product not found" };
  const title = product.modelNumber ? `${product.brand.name} ${product.modelNumber} ${product.name}` : `${product.brand.name} ${product.name}`;
  const image = product.gallery[0].src;
  return {
    title,
    description: product.summary,
    alternates: { canonical: `/product/${product.slug}` },
    openGraph: { title, description: product.summary, type: "website", ...(image ? { images: [{ url: image }] } : {}) },
  };
}

/**
 * Unknown slugs must answer with a real 404, which only works when notFound()
 * runs before the response starts streaming, so this page waits for its slug
 * (known slugs are prerendered, so they still load fast).
 */
export const instant = false;

export default async function ProductPage({ params, searchParams }: PageProps<"/product/[slug]">) {
  const { slug } = await params;
  // Shared product content (names, specs, photos). Prices for the actual
  // viewer come from BuyBoxSection; this public copy feeds JSON-LD only.
  const product = await getProductDetail(slug, VISITOR);
  if (!product) notFound();
  const category = await getCategory(product.category.slug);

  const crumbs = [
    { href: "/", label: "Home" },
    ...(category?.parent ? [{ href: `/category/${category.parent.slug}`, label: category.parent.name }] : []),
    { href: `/category/${product.category.slug}`, label: product.category.name },
    { href: `/product/${product.slug}`, label: product.name },
  ];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${product.brand.name} ${product.name}`,
    description: product.summary,
    brand: { "@type": "Brand", name: product.brand.name },
    ...(product.modelNumber ? { model: product.modelNumber } : {}),
    image: product.gallery.filter((g) => g.src).map((g) => new URL(g.src as string, SITE_ORIGIN).toString()),
    ...(product.kind === "BUYABLE" && product.variants.length
      ? {
          sku: product.variants[product.defaultVariant]?.sku,
          // Customer prices only — never a trade price (frontend.md §4.1).
          offers: {
            "@type": "AggregateOffer",
            priceCurrency: "INR",
            lowPrice: (Math.min(...product.variants.map((v) => v.price.amountPaise)) / 100).toFixed(2),
            highPrice: (Math.max(...product.variants.map((v) => v.price.amountPaise)) / 100).toFixed(2),
            offerCount: product.variants.length,
            availability: product.variants.some((v) => v.stock.state !== "OUT_OF_STOCK")
              ? "https://schema.org/InStock"
              : "https://schema.org/OutOfStock",
          },
        }
      : {}),
  };

  return (
    <>
      <div className="page-wrap pt-6 pb-6 md:pt-8">
        <Breadcrumbs items={crumbs} origin={SITE_ORIGIN} />
      </div>

      <section className="page-wrap grid gap-8 pb-14 md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] md:gap-10 lg:gap-16 md:pb-20">
        <Gallery images={product.gallery} name={product.name} />
        <div className="flex min-w-0 flex-col gap-6 md:sticky md:top-[104px] md:self-start">
          <div>
            <p className="text-[13px] font-bold tracking-[0.06em] text-grey-500 uppercase">
              {product.brand.name}
              {product.modelNumber && <span className="text-grey-400"> · Model {product.modelNumber}</span>}
            </p>
            <h1 className="mt-2 text-[28px] leading-[1.12] font-extrabold md:text-[36px]">{product.name}</h1>
            <p className="mt-3 text-[16px] text-grey-600">{product.summary}</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {product.highlights.filter(Boolean).map((h) => (
                <li key={h} className="rounded-chip bg-grey-200 px-2.5 py-1.5 text-[13px] font-semibold text-grey-900">
                  {h}
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-border-soft pt-6">
            <Suspense fallback={<BuyBoxSkeleton />}>
              <BuyBoxSection slug={product.slug} searchParams={searchParams} />
            </Suspense>
          </div>

          <ul className="grid gap-3 rounded-card bg-grey-50 p-5 text-[14.5px] text-grey-700">
            <li className="flex items-center gap-3">
              <FileText className="size-5 flex-none text-grey-900" strokeWidth={1.75} aria-hidden />
              GST invoice with your GSTIN for input credit
            </li>
            <li className="flex items-center gap-3">
              <Truck className="size-5 flex-none text-grey-900" strokeWidth={1.75} aria-hidden />
              Dispatched from our Palsana, Surat store
            </li>
            <li className="flex items-center gap-3">
              <ShieldCheck className="size-5 flex-none text-grey-900" strokeWidth={1.75} aria-hidden />
              Genuine stock with the maker&rsquo;s warranty
            </li>
          </ul>
        </div>
      </section>

      <section aria-label="Product details" className="border-t border-border-soft bg-surface py-14 md:py-20">
        <div className="page-wrap grid gap-12 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:gap-16">
          <div>
            <h2 className="mb-5 text-[22px] font-extrabold md:text-[26px]">Specifications</h2>
            <SpecTable specs={product.specs} />
          </div>
          <div>
            <h2 className="mb-5 text-[22px] font-extrabold md:text-[26px]">About this product</h2>
            <div className="grid gap-4 text-[16px] leading-[1.7] text-grey-700">
              {product.description.map((para) => (
                <p key={para.slice(0, 32)}>{para}</p>
              ))}
            </div>
          </div>
        </div>
      </section>

      <Suspense fallback={null}>
        <RelatedProducts slug={product.slug} categoryName={product.category.name} />
      </Suspense>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </>
  );
}
