"use client";

import { Check, RotateCcw } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import type { Product } from "@/data/store";
import { useCatalogue } from "@/lib/catalogue-context";

import { CardsToCome } from "./cards-to-come";
import { Dialog } from "./dialog";
import { ProductBuy } from "./product-buy";
import { ProductCard } from "./product-card";
import { ProductLink } from "./product-link";

const EASE = [0.22, 1, 0.36, 1] as const;

/** Filters live in the URL, so a menu link, a refresh or a shared link opens the same view. */
export function Catalogue() {
  const { categories, products, ready } = useCatalogue();
  const tabs = [{ slug: "", name: "All products" }, ...categories];
  const brands = [...new Set(products.flatMap((p) => p.brand ?? []))].sort();
  const params = useSearchParams();
  const get = (key: string) => params.get(key) ?? "";
  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    window.history.replaceState(null, "", next.size ? `?${next}` : window.location.pathname);
  };

  const category = categories.some((c) => c.slug === get("category")) ? get("category") : "";
  const brand = brands.includes(get("brand")) ? get("brand") : "";
  const custom = get("custom") === "1";
  const sort = get("sort");

  const shown = products.filter((p) => (!category || p.category === category) && (!brand || p.brand === brand) && (!custom || p.quote));
  if (sort === "name") shown.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "brand") shown.sort((a, b) => (a.brand ?? "~").localeCompare(b.brand ?? "~"));

  const clear = () => set({ category: "", brand: "", custom: "", sort: "" });
  const dirty = Boolean(category || brand || custom || sort);

  if (!ready) return <CardsToCome className="lg:grid-cols-4" />;
  return (
    <>
      <div role="region" aria-label="Filter products" className="mb-3 flex flex-wrap items-center gap-2.5 rounded-[30px] border border-line bg-panel p-2 min-[1400px]:rounded-full">
        <fieldset className="no-scrollbar min-w-0 overflow-x-auto rounded-full border border-line-strong bg-card p-[3px] max-[1399px]:w-full">
          <legend className="sr-only">Category</legend>
          <div className="flex w-max gap-0.5">
            {tabs.map((t) => (
              <label key={t.slug} className={`relative flex h-10 cursor-pointer items-center rounded-full px-4 text-sm whitespace-nowrap transition-colors has-focus-visible:outline-2 has-focus-visible:outline-ink ${category === t.slug ? "chosen font-semibold text-white" : "text-ink-2 hover:text-ink"}`}>
                <input type="radio" name="category" value={t.slug} checked={category === t.slug} onChange={() => set({ category: t.slug })} className="absolute inset-0 cursor-pointer opacity-0" />
                {/* One marker that travels between the chips. */}
                {category === t.slug && (
                  <m.span
                    layoutId="category-marker"
                    transition={{ type: "spring", stiffness: 420, damping: 38, mass: 0.9 }}
                    className="chosen absolute inset-0 rounded-full bg-red-600"
                  />
                )}
                <span className="pointer-events-none relative">{t.name}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid w-full grid-cols-2 gap-2 max-[359px]:grid-cols-1 sm:flex sm:w-auto sm:flex-1 min-[1400px]:justify-end">
          <label className={`flex h-[46px] cursor-pointer items-center gap-2 rounded-full whitespace-nowrap max-sm:order-last max-sm:col-span-full border border-line-strong px-4 text-sm transition-colors hover:text-ink has-focus-visible:outline-2 has-focus-visible:outline-ink ${custom ? "bg-raised text-ink" : "bg-card text-ink-2"}`}>
            <input type="checkbox" checked={custom} onChange={(e) => set({ custom: e.target.checked ? "1" : "" })} className="sr-only" />
            <span className={`grid size-[18px] place-items-center rounded-md border ${custom ? "border-red-600 bg-red-600 text-white" : "border-line-strong"}`}>{custom && <Check size={12} strokeWidth={3} />}</span>
            Price on request
          </label>
          <Menu label="Brand" value={brand} onChange={(v) => set({ brand: v })} options={[["", "All"], ...brands.map((b): [string, string] => [b, b])]} />
          <Menu label="Sort" value={sort} onChange={(v) => set({ sort: v })} options={[["", "Category"], ["name", "Name A–Z"], ["brand", "Brand A–Z"]]} />
        </div>
      </div>

      <div className="mb-4 flex min-h-11 items-center justify-between px-2">
        <p aria-live="polite" className="flex items-baseline gap-1.5 px-2 text-sm text-ink-3 tabular-nums">
          <span className="relative inline-grid overflow-clip text-base font-bold text-ink">
            <AnimatePresence initial={false} mode="popLayout">
              <m.span key={shown.length} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.28, ease: EASE }}>
                {shown.length}
              </m.span>
            </AnimatePresence>
          </span>
          of {products.length} products
        </p>
        {dirty && (
          <button type="button" onClick={clear} className="flex h-11 items-center gap-1.5 rounded-full px-4 text-sm text-ink-2 hover:bg-raised hover:text-ink">
            <RotateCcw size={14} strokeWidth={2} />
            Clear filters
          </button>
        )}
      </div>

      {shown.length ? (
        <ul className="later-cards grid grid-cols-2 gap-3 min-[960px]:gap-4 md:grid-cols-3 lg:grid-cols-4">
          <AnimatePresence mode="popLayout">
            {shown.map((p) => (
              <m.li key={p.id} layout initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }} transition={{ duration: 0.4, ease: EASE }}>
                <Tile product={p} onOpen={() => set({ item: p.id })} />
              </m.li>
            ))}
          </AnimatePresence>
        </ul>
      ) : (
        <div className="grid justify-items-center gap-5 rounded-band border border-line py-20 text-center">
          <p className="text-xl font-bold tracking-tight">No products match these filters.</p>
          <button type="button" onClick={clear} className="btn btn-red">
            Clear filters
          </button>
        </div>
      )}
      <Details product={products.find((p) => p.id === get("item"))} onClose={() => set({ item: "" })} />
    </>
  );
}

/** A real select, so keyboard and screen readers work. Browsers that can't style the open list show their own. */
function Menu({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  return (
    <label className="relative flex h-[46px] items-center rounded-full border border-line-strong bg-card text-sm transition-colors hover:bg-raised">
      <span className="pointer-events-none absolute left-4 text-ink-3">{label}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} style={{ paddingLeft: label === "Brand" ? 62 : 50 }} className="menu h-full cursor-pointer rounded-full font-medium max-sm:w-full">
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The shared card with the sizes as links of their own. Products with options open the popup, so nobody orders "1 wire". */
function Tile({ product: p, onOpen }: { product: Product; onOpen: () => void }) {
  const sizes = p.options.find((o) => /size/i.test(o.name)) ?? p.options[0];
  return (
    <ProductCard product={p} heading="h2" onOpen={onOpen} sizes="(min-width: 1384px) 300px, (min-width: 1024px) 22vw, (min-width: 768px) 29vw, 42vw">
      {sizes && (
        // On phones they stay on one row and scroll sideways. The padding is room for the focus outline.
        <ul aria-label={sizes.name} className="no-scrollbar relative -mx-1 mt-1.5 -mb-1 flex gap-x-1.5 gap-y-2 p-1 max-md:overflow-x-auto md:flex-wrap">
          {sizes.values.slice(0, 4).map((v) => (
            <li key={v} className="relative flex-none">
              {/* The part before it makes the chip easier to hit with a thumb. */}
              <ProductLink slug={p.id} pick={v} aria-label={`${p.name}, ${v}`} className="flex h-9 items-center rounded-control border border-line-strong px-2.5 text-[13px] font-semibold text-ink-2 transition-colors before:absolute before:-inset-y-1 before:inset-x-0 hover:border-ink hover:text-ink">
                {v}
              </ProductLink>
            </li>
          ))}
        </ul>
      )}
    </ProductCard>
  );
}

function Details({ product, onClose }: { product?: Product; onClose: () => void }) {
  return (
    <Dialog open={Boolean(product)} onClose={onClose} title={product?.name ?? ""} className="m-auto max-h-[calc(100dvh-24px)] w-[min(920px,calc(100vw-24px))]">
      {product && (
        <div className="grid gap-6 overflow-y-auto p-4 pt-0 md:grid-cols-2">
          <div className="relative min-h-[240px] overflow-clip rounded-card bg-raised md:min-h-[440px]">
            <Image src={product.image} alt="" fill sizes="(min-width: 768px) 440px, 100vw" className="object-cover" />
          </div>
          <div className="flex flex-col px-2 pb-2">
            <p className="text-[17px] leading-relaxed text-ink-2">{product.text}</p>
            <dl className="mt-6 mb-6">
              {[...(product.brand ? [["Brand", product.brand]] : []), ...product.specs.slice(0, 5)].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-6 border-t border-line py-3">
                  <dt className="text-ink-3">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <ProductBuy key={product.id} product={product} onAdded={onClose} />
            <div className="mt-3 flex flex-wrap justify-center gap-x-6 text-[15px] text-ink-2 *:inline-flex *:min-h-11 *:items-center *:underline *:underline-offset-4 *:hover:text-ink">
              <ProductLink slug={product.id}>
                See full details
              </ProductLink>
              <Link href="/contact">Ask us about this product</Link>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}
