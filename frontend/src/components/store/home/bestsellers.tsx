"use client";

import { useLayoutEffect, useRef, useState } from "react";

import { cn } from "@/lib/cn";
import { ProductCard } from "@/components/store/product-card";
import type { ViewerProduct } from "@/shared/types/catalog";

const FILTERS = [
  { key: "all", label: "All", parents: [] as string[] },
  { key: "lighting", label: "Lighting", parents: ["lighting"] },
  { key: "wires", label: "Wires", parents: ["wires-cables"] },
  { key: "fans", label: "Fans & cooling", parents: ["fans-ventilation", "cooling"] },
  { key: "panels", label: "Panels", parents: ["switchgear-panels"] },
];

/** Segmented filter with a sliding indicator, over the bestseller grid. */
export function Bestsellers({ products, heading }: { products: ViewerProduct[]; heading: React.ReactNode }) {
  const [filter, setFilter] = useState("all");
  const groupRef = useRef<HTMLDivElement>(null);
  const [indicator, setIndicator] = useState<{ left: number; width: number } | null>(null);

  const available = FILTERS.filter(
    (f) => f.key === "all" || products.some((p) => f.parents.includes(p.category.parentSlug)),
  );
  const active = available.find((f) => f.key === filter) ?? available[0];
  const shown = active.key === "all" ? products : products.filter((p) => active.parents.includes(p.category.parentSlug));

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    const place = () => {
      const btn = group.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      if (btn) setIndicator({ left: btn.offsetLeft, width: btn.offsetWidth });
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(group);
    return () => ro.disconnect();
  }, [active.key]);

  return (
    <>
      <div className="mb-[34px] flex flex-wrap items-end justify-between gap-6">
        {heading}
        <div
          ref={groupRef}
          role="group"
          aria-label="Filter bestsellers"
          className="no-scrollbar relative flex max-w-full gap-1.5 overflow-x-auto rounded-[12px] border border-border bg-surface p-[5px]"
        >
          {indicator && (
            <span
              aria-hidden
              className="absolute top-[5px] h-10 rounded-tag bg-grey-900 transition-[left,width] duration-[350ms] ease-brand"
              style={{ left: indicator.left, width: indicator.width }}
            />
          )}
          {available.map((f) => {
            const on = f.key === active.key;
            return (
              <button
                key={f.key}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(f.key)}
                className={cn(
                  "relative z-[1] h-10 rounded-tag px-4 text-[14.5px] font-semibold whitespace-nowrap transition-colors duration-300",
                  on ? (indicator ? "text-grey-0" : "bg-grey-900 text-grey-0") : "text-grey-600 hover:text-grey-900",
                )}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>
      <p className="sr-only" aria-live="polite">
        Showing {shown.length} {shown.length === 1 ? "product" : "products"}
      </p>
      <ul key={active.key} className="grid grid-cols-2 gap-[14px] md:grid-cols-3 md:gap-5 lg:grid-cols-4">
        {shown.map((p) => (
          <li key={p.id} className="flex animate-[menu-in_0.42s_var(--ease-brand)] flex-col [&>article]:flex-1">
            <ProductCard product={p} />
          </li>
        ))}
      </ul>
    </>
  );
}
