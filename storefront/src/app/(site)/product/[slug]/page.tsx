import { ChevronRight, FileText, ShieldCheck, Truck } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Price, Stock } from "@/components/price";
import { ProductBuy } from "@/components/product-buy";
import { ProductGallery } from "@/components/product-gallery";
import { DETAILS } from "@/data/details";
import { CATEGORIES, type Product, PRODUCTS } from "@/data/store";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ v?: string | string[] }> };

/** Any other address is a real 404. */
export const dynamicParams = false;
export const generateStaticParams = () => PRODUCTS.map((p) => ({ slug: p.id }));

const find = async (params: Props["params"]) => {
  const { slug } = await params;
  return PRODUCTS.find((p) => p.id === slug) ?? notFound();
};
const modelOf = (p: Product) => p.specs.find(([k]) => k === "Model")?.[1];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await find(params);
  return { title: p.brand ? `${p.brand} ${p.name}` : p.name, description: `${p.text} ${p.line}.` };
}

/** Same layout as /product/[slug] in frontend/. */
export default async function ProductPage({ params, searchParams }: Props) {
  const p = await find(params);
  const d = DETAILS[p.id]!;
  const { v } = await searchParams;
  const category = CATEGORIES.find((c) => c.slug === p.category)!;
  const model = modelOf(p);
  const related = PRODUCTS.filter((x) => x !== p && x.category === p.category).slice(0, 4);
  // No offers in here: the prices are still samples, and search engines would show them.
  const jsonLd = { "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.text, category: category.name, ...(p.brand && { brand: { "@type": "Brand", name: p.brand } }), ...(model && { model }) };
  const crumb = "inline-flex min-h-11 items-center hover:text-ink hover:underline hover:underline-offset-4";
  const next = <ChevronRight size={14} strokeWidth={2} aria-hidden className="mx-1.5 text-ink-3" />;

  return (
    <>
      <div className="wrap pt-28 pb-14 min-[960px]:pt-30 min-[960px]:pb-20">
        <nav aria-label="Breadcrumb" className="mb-2">
          <ol className="flex flex-wrap items-center text-[13.5px] text-ink-3 *:flex *:items-center">
            <li>
              <Link href="/" className={crumb}>
                Home
              </Link>
              {next}
            </li>
            <li>
              <Link href={`/products?category=${category.slug}`} className={crumb}>
                {category.name}
              </Link>
              {next}
            </li>
            <li aria-current="page" className="font-semibold text-ink">
              {p.name}
            </li>
          </ol>
        </nav>

        <div className="grid grid-cols-1 items-start gap-8 min-[960px]:grid-cols-[1.05fr_1fr] min-[960px]:gap-10 lg:gap-16">
          <ProductGallery key={p.id} images={[p.image, ...(p.more ?? [])]} position={p.position} name={p.name} />

          <section aria-label="Order" className="grid min-w-0 gap-6">
            <div>
              <p className="text-[13px] font-bold tracking-[0.06em] text-ink-2 uppercase">
                {p.brand ?? category.name}
                {model && <span className="text-ink-3"> · Model {model}</span>}
              </p>
              <h1 className="mt-2 text-[28px] leading-[1.12] font-extrabold tracking-[-0.03em] min-[960px]:text-[36px]">{p.name}</h1>
              <p className="mt-3 text-ink-2">{p.text}</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {d.highlights.map((h) => (
                  <li key={h} className="rounded-chip bg-raised px-2.5 py-1.5 text-[13px] font-semibold">
                    {h}
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-line pt-6">
              <ProductBuy key={p.id} product={p} details={d} picked={typeof v === "string" ? v : undefined} />
            </div>

            <ul className="grid gap-3 rounded-card bg-panel p-5 text-[14.5px] text-ink-2 *:flex *:items-center *:gap-3 [&_svg]:flex-none [&_svg]:text-ink">
              <li>
                <FileText size={20} strokeWidth={1.75} aria-hidden />
                GST invoice with your GSTIN for input credit
              </li>
              <li>
                <Truck size={20} strokeWidth={1.75} aria-hidden />
                Dispatched from our Palsana, Surat store
              </li>
              <li>
                <ShieldCheck size={20} strokeWidth={1.75} aria-hidden />
                Genuine stock with the maker&rsquo;s warranty
              </li>
            </ul>
          </section>
        </div>
      </div>

      <div className="section border-y border-line bg-card">
        <div className="wrap grid gap-12 min-[960px]:grid-cols-[1.2fr_1fr] lg:gap-16">
          <section aria-labelledby="specs-title">
            <h2 id="specs-title" className="mb-5 text-[22px] font-extrabold tracking-[-0.02em] min-[960px]:text-[26px]">
              Specifications
            </h2>
            <table className="w-full border-collapse text-[15px]">
              <tbody>
                {d.specs.map(([k, value]) => (
                  <tr key={k} className="border-b border-line odd:bg-page">
                    <th scope="row" className="w-[42%] px-4 py-3 text-left align-top font-semibold text-ink-2">
                      {k}
                    </th>
                    <td className="px-4 py-3 align-top tabular-nums">{value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section aria-labelledby="about-title">
            <h2 id="about-title" className="mb-5 text-[22px] font-extrabold tracking-[-0.02em] min-[960px]:text-[26px]">
              About this product
            </h2>
            <div className="grid gap-4 leading-[1.7] text-ink-2">
              {d.about.map((text) => (
                <p key={text}>{text}</p>
              ))}
            </div>
          </section>
        </div>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related-title" className="section">
          <div className="wrap">
            <p className="mb-2.5 text-[13px] font-bold tracking-[0.1em] text-red-400 uppercase">{category.name}</p>
            <h2 id="related-title" className="mb-8 text-[26px] leading-[1.1] font-extrabold tracking-[-0.03em] min-[960px]:text-[32px]">
              More from this category
            </h2>
            <ul className="grid grid-cols-2 gap-3.5 min-[960px]:gap-5 lg:grid-cols-4">
              {related.map((x) => (
                <li key={x.id}>
                  <RelatedCard product={x} />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </>
  );
}

function RelatedCard({ product: p }: { product: Product }) {
  const { highlights, variants, per, quote } = DETAILS[p.id]!;
  const first = variants && Object.values(variants)[0];
  return (
    <Link href={`/product/${p.id}`} className="group flex h-full flex-col overflow-clip rounded-card border border-line bg-card transition-[translate,border-color] duration-300 ease-out-soft hover:-translate-y-1 hover:border-line-strong">
      <span className="relative block aspect-square overflow-clip bg-raised">
        <Image src={p.image} alt="" fill sizes="(min-width: 1024px) 25vw, 50vw" style={{ objectPosition: p.position }} className="object-cover transition-[scale] duration-700 ease-out-soft group-hover:scale-105" />
      </span>
      <span className="flex justify-between gap-2 bg-raised px-3 py-2 text-xs font-semibold sm:px-3.5">
        <span className="truncate">{highlights[0]}</span>
        <span className="flex-none text-ink-2 max-sm:hidden">{highlights[1]}</span>
      </span>
      <div className="flex flex-1 flex-col gap-2.5 p-3 pb-4 sm:p-4">
        {p.brand && <span className="text-[12.5px] font-bold tracking-[0.04em] text-ink-3 uppercase">{[p.brand, modelOf(p)].filter(Boolean).join(" ")}</span>}
        <span className="text-[14.5px] leading-[1.3] font-bold tracking-[-0.01em] sm:text-[16.5px]">{p.name}</span>
        <div className="mt-auto grid gap-2.5">
          {first && <Price variant={first} per={per} />}
          {first && <Stock variant={first} />}
          {quote && <span className="text-[13px] font-semibold text-ink-2">{quote[0]}</span>}
        </div>
        <span className="flex h-[46px] items-center justify-center rounded-control border-[1.5px] border-ink text-[15px] font-bold transition-colors group-hover:bg-ink group-hover:text-page">View details</span>
      </div>
    </Link>
  );
}
