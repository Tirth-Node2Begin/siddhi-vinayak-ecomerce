"use client";

import { Check, Plus, RotateCcw } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { CATEGORIES, type Product, PRODUCTS } from "@/data/store";
import { addToCart } from "@/lib/cart";

import { choicesOf, SaveButton } from "./cart-parts";
import { Dialog } from "./dialog";
import { ProductBuy } from "./product-buy";

const TABS = [{ slug: "", name: "All products" }, ...CATEGORIES];
const BRANDS = [...new Set(PRODUCTS.flatMap((p) => p.brand ?? []))].sort();
const EASE = [0.22, 1, 0.36, 1] as const;

/** Filters live in the URL, so a menu link, a refresh or a shared link opens the same view. */
export function Catalogue() {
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

  const category = CATEGORIES.some((c) => c.slug === get("category")) ? get("category") : "";
  const brand = BRANDS.includes(get("brand")) ? get("brand") : "";
  const custom = get("custom") === "1";
  const sort = get("sort");

  const shown = PRODUCTS.filter((p) => (!category || p.category === category) && (!brand || p.brand === brand) && (!custom || p.madeToOrder));
  if (sort === "name") shown.sort((a, b) => a.name.localeCompare(b.name));
  if (sort === "brand") shown.sort((a, b) => (a.brand ?? "~").localeCompare(b.brand ?? "~"));

  const clear = () => set({ category: "", brand: "", custom: "", sort: "" });
  const dirty = Boolean(category || brand || custom || sort);

  return (
    <>
      <div role="region" aria-label="Filter products" className="mb-3 flex flex-wrap items-center gap-2.5 rounded-[30px] border border-line bg-panel p-2 shadow-[inset_0_1px_0_rgb(255_255_255/0.05)] min-[1400px]:rounded-full">
        <fieldset className="no-scrollbar min-w-0 overflow-x-auto rounded-full border border-line bg-white/3 p-[3px] max-[1399px]:w-full">
          <legend className="sr-only">Category</legend>
          <div className="flex w-max gap-0.5">
            {TABS.map((t) => (
              <label key={t.slug} className={`relative flex h-10 cursor-pointer items-center rounded-full px-4 text-sm whitespace-nowrap transition-colors has-focus-visible:outline-2 has-focus-visible:outline-ink ${category === t.slug ? "text-ink" : "text-ink-2 hover:text-ink"}`}>
                <input type="radio" name="category" value={t.slug} checked={category === t.slug} onChange={() => set({ category: t.slug })} className="absolute inset-0 cursor-pointer opacity-0" />
                {/* One marker that travels between the chips. */}
                {category === t.slug && (
                  <m.span
                    layoutId="category-marker"
                    transition={{ type: "spring", stiffness: 420, damping: 38, mass: 0.9 }}
                    className="absolute inset-0 rounded-full bg-linear-to-b from-white/16 to-white/8 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14),inset_0_1px_0_rgb(255_255_255/0.12)]"
                  />
                )}
                <span className="pointer-events-none relative">{t.name}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-1 min-[1400px]:justify-end">
          <label className={`flex h-[46px] cursor-pointer items-center gap-2 rounded-full max-sm:order-last max-sm:col-span-2 border border-line px-4 text-sm transition-colors hover:text-ink has-focus-visible:outline-2 has-focus-visible:outline-ink ${custom ? "bg-white/10 text-ink" : "text-ink-2"}`}>
            <input type="checkbox" checked={custom} onChange={(e) => set({ custom: e.target.checked ? "1" : "" })} className="sr-only" />
            <span className={`grid size-[18px] place-items-center rounded-md border ${custom ? "border-ink bg-ink text-page" : "border-line-strong"}`}>{custom && <Check size={12} strokeWidth={3} />}</span>
            Made to order
          </label>
          <Menu label="Brand" value={brand} onChange={(v) => set({ brand: v })} options={[["", "All"], ...BRANDS.map((b): [string, string] => [b, b])]} />
          <Menu label="Sort" value={sort} onChange={(v) => set({ sort: v })} options={[["", "By category"], ["name", "Name A–Z"], ["brand", "Brand A–Z"]]} />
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
          of {PRODUCTS.length} products
        </p>
        {dirty && (
          <button type="button" onClick={clear} className="flex h-11 items-center gap-1.5 rounded-full px-4 text-sm text-ink-2 hover:bg-white/10 hover:text-ink">
            <RotateCcw size={14} strokeWidth={2} />
            Clear filters
          </button>
        )}
      </div>

      {shown.length ? (
        <ul className="grid grid-cols-2 gap-3 min-[960px]:gap-4 md:grid-cols-3 lg:grid-cols-4">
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
          <button type="button" onClick={clear} className="btn bg-ink text-page hover:bg-white">
            Clear filters
          </button>
        </div>
      )}
      <Details product={PRODUCTS.find((p) => p.id === get("item"))} onClose={() => set({ item: "" })} />
    </>
  );
}

/** A real select, so keyboard and screen readers work. Browsers that can't style the open list show their own dark one. */
function Menu({ label, value, options, onChange }: { label: string; value: string; options: [string, string][]; onChange: (value: string) => void }) {
  return (
    <label className="relative flex h-[46px] items-center rounded-full border border-line bg-white/5 text-sm transition-colors hover:bg-white/10">
      <span className="pointer-events-none absolute left-4 text-ink-3">{label}</span>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} style={{ paddingLeft: label === "Brand" ? 64 : 54 }} className="menu h-full cursor-pointer rounded-full font-medium max-sm:w-full">
        {options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

/** The whole card opens the product page. The heart, the plus and the sizes sit on top of it as their own buttons and links. */
function Tile({ product: p, onOpen }: { product: Product; onOpen: () => void }) {
  const sizes = p.options?.find((o) => o.name === "Size") ?? p.options?.[0];
  return (
    <article className="group relative flex h-full flex-col rounded-[24px] border border-line bg-panel p-2 transition-colors hover:border-line-strong hover:bg-card">
      <div className="relative aspect-[4/5] w-full overflow-clip rounded-[16px] bg-raised">
        <Image src={p.image} alt="" fill sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw" style={{ objectPosition: p.position }} className="object-cover transition-[scale] duration-700 ease-out-soft group-hover:scale-105" />
        {p.madeToOrder && <span className="absolute bottom-3 left-3 rounded-full bg-ink px-3 py-1.5 text-xs font-semibold text-page">Made to order</span>}
      </div>
      <div className="flex items-start gap-2 px-2 pt-4 pb-2">
        <div className="min-w-0 flex-1">
          <h2 className="leading-snug font-bold tracking-tight min-[960px]:text-[17px]">
            <Link
              href={`/product/${p.id}`}
              className="after:absolute after:inset-0 after:rounded-[24px] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-ink"
            >
              {p.name}
            </Link>
          </h2>
          <p className="mt-1 text-sm text-ink-2">{p.line}</p>
        </div>
        {/* Products with options open the popup first, so nobody orders "1 wire". */}
        <button type="button" aria-label={`Add ${p.name} to cart`} onClick={() => (choicesOf(p.id) ? onOpen() : addToCart([{ id: p.id }]))} className="relative grid size-11 flex-none place-items-center rounded-full border border-line-strong transition-colors hover:border-ink hover:bg-ink hover:text-page">
          <Plus size={19} strokeWidth={2} />
        </button>
      </div>
      {sizes && (
        <ul aria-label={sizes.name} className="mt-auto flex flex-wrap gap-1.5 px-2 pt-1 pb-2">
          {sizes.values.map((v) => (
            <li key={v} className="relative">
              <Link href={`/product/${p.id}?v=${encodeURIComponent(v)}`} aria-label={`${p.name}, ${v}`} className="flex h-9 items-center rounded-control border border-line px-2.5 text-[13px] font-semibold text-ink-2 transition-colors hover:border-ink hover:text-ink">
                {v}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <SaveButton id={p.id} className="absolute! top-4 right-4" />
    </article>
  );
}

function Details({ product, onClose }: { product?: Product; onClose: () => void }) {
  return (
    <Dialog open={Boolean(product)} onClose={onClose} title={product?.name ?? ""} className="m-auto max-h-[calc(100dvh-24px)] w-[min(920px,calc(100vw-24px))]">
      {product && (
        <div className="grid gap-6 overflow-y-auto p-4 pt-0 md:grid-cols-2">
          <div className="relative min-h-[240px] overflow-clip rounded-card bg-raised md:min-h-[440px]">
            <Image src={product.image} alt="" fill sizes="(min-width: 768px) 440px, 100vw" style={{ objectPosition: product.position }} className="object-cover" />
          </div>
          <div className="flex flex-col px-2 pb-2">
            <p className="text-[17px] leading-relaxed text-ink-2">{product.text}</p>
            <dl className="mt-6 mb-6">
              {(product.brand ? [["Brand", product.brand], ...product.specs] : product.specs).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-6 border-t border-line py-3">
                  <dt className="text-ink-3">{k}</dt>
                  <dd className="text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <ProductBuy key={product.id} product={product} onAdded={onClose} />
            <div className="mt-3 flex flex-wrap justify-center gap-x-6 text-[15px] text-ink-2 *:inline-flex *:min-h-11 *:items-center *:underline *:underline-offset-4 *:hover:text-ink">
              <Link href={`/product/${product.id}`}>See full details</Link>
              <Link href="/contact">Ask us about this product</Link>
            </div>
          </div>
        </div>
      )}
    </Dialog>
  );
}
