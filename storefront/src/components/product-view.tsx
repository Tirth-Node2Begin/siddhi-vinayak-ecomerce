"use client";

import { ChevronRight, FileText, ShieldCheck, Truck } from "lucide-react";
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";

import { useCatalogue } from "@/lib/catalogue-context";

import { ProductBuy } from "./product-buy";
import { ProductCard } from "./product-card";
import { ProductGallery } from "./product-gallery";

const never = () => () => {};
/** Which product: the last part of the address. One built page serves them all. Nothing while it is being built. */
const useSlug = () => useSyncExternalStore(never, () => decodeURIComponent(window.location.pathname.split("/")[2] ?? ""), () => null);

export function ProductView() {
  const slug = useSlug();
  const { page, categories, products, ready } = useCatalogue();
  const p = slug === null ? undefined : page(slug);
  const title = p && `${p.brand && !p.name.toLowerCase().startsWith(p.brand.toLowerCase()) ? `${p.brand} ` : ""}${p.name} | Siddhi Vinayak Power Solutions`;
  // PHP has set it already, but Next.js puts back the one of the built page once it has loaded.
  useEffect(() => {
    if (!title) return;
    const keep = () => {
      if (document.title !== title) document.title = title;
    };
    keep();
    const watch = new MutationObserver(keep);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [title]);

  if (!ready || slug === null) return <ToCome />;
  const category = p && categories.find((c) => c.slug === p.category);
  if (!p || !category) return <Gone />;
  const picked = new URLSearchParams(window.location.search).get("v") ?? undefined;
  const specs: [string, string][] = [...(p.brand ? [["Brand", p.brand] as [string, string]] : []), ...(p.model ? [["Model", p.model] as [string, string]] : []), ...p.specs];
  const related = products.filter((x) => x.id !== p.id && x.category === p.category).slice(0, 4);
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
          <ProductGallery key={p.id} images={p.gallery} name={p.name} />

          <section aria-label="Order" className="grid min-w-0 gap-6">
            <div>
              <p className="text-[13px] font-bold tracking-[0.06em] text-ink-2 uppercase">
                {p.brand ?? category.name}
                {p.model && <span className="text-ink-3"> · Model {p.model}</span>}
              </p>
              <h1 className="mt-2 text-[28px] leading-[1.12] font-extrabold tracking-[-0.03em] min-[960px]:text-[36px]">{p.name}</h1>
              <p className="mt-3 text-ink-2">{p.text}</p>
              <ul className="mt-4 flex flex-wrap gap-2">
                {p.specs.slice(0, 3).map(([k, value]) => (
                  <li key={k} className="rounded-chip bg-raised px-2.5 py-1.5 text-[13px] font-semibold">
                    <span className="text-ink-2">{k}</span> {value}
                  </li>
                ))}
              </ul>
            </div>

            <div className="border-t border-line pt-6">
              <ProductBuy key={p.id} product={p} picked={picked} />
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

      <div className="section border-y border-line bg-panel">
        <div className="wrap grid gap-12 min-[960px]:grid-cols-[1.2fr_1fr] lg:gap-16">
          <section aria-labelledby="specs-title">
            <h2 id="specs-title" className="mb-5 text-[22px] font-extrabold tracking-[-0.02em] min-[960px]:text-[26px]">
              Specifications
            </h2>
            <table className="w-full border-collapse text-[15px]">
              <tbody>
                {specs.map(([k, value]) => (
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
              {p.about.map((text) => (
                <p key={text} className="whitespace-pre-line">
                  {text}
                </p>
              ))}
            </div>
            {p.datasheet && (
              <a href={p.datasheet} target="_blank" rel="noreferrer" className="pill mt-6">
                <FileText size={16} strokeWidth={2} aria-hidden />
                Datasheet (PDF)
              </a>
            )}
          </section>
        </div>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related-title" className="section">
          <div className="wrap">
            <p className="mb-2.5 text-[13px] font-bold tracking-[0.1em] text-red-600 uppercase">{category.name}</p>
            <h2 id="related-title" className="mb-8 text-[26px] leading-[1.1] font-extrabold tracking-[-0.03em] min-[960px]:text-[32px]">
              More from this category
            </h2>
            <ul className="grid grid-cols-2 gap-3.5 min-[960px]:gap-5 lg:grid-cols-4">
              {related.map((x) => (
                <li key={x.id}>
                  <ProductCard product={x} sizes="(min-width: 1384px) 300px, (min-width: 1024px) 22vw, 45vw" />
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </>
  );
}

function ToCome() {
  return (
    <div role="status" className="wrap grid gap-8 pt-40 pb-20 min-[960px]:grid-cols-[1.05fr_1fr] lg:gap-16">
      <span className="sr-only">Loading the product</span>
      <div aria-hidden className="aspect-square rounded-band bg-raised motion-safe:animate-pulse" />
      <div aria-hidden className="grid content-start gap-4">
        <div className="h-4 w-1/4 rounded bg-raised" />
        <div className="h-10 w-4/5 rounded bg-raised" />
        <div className="h-4 w-full rounded bg-raised" />
      </div>
    </div>
  );
}

function Gone() {
  return (
    <div className="wrap grid min-h-[80svh] content-center justify-items-start gap-5 pt-32">
      <h1 className="h-section">This product isn&apos;t here any more</h1>
      <Link href="/products" className="btn btn-red">
        See our products
      </Link>
    </div>
  );
}
