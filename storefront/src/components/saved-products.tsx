"use client";

import { ArrowRight, Heart, RotateCcw, ShoppingCart, Trash2 } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useState } from "react";

import { hasChoices } from "@/data/store";
import { addToCart, restoreSaved, toggleSaved, useStore } from "@/lib/cart";
import { useCatalogue } from "@/lib/catalogue-context";

import { Empty, Panel } from "./account-parts";
import { Thumb } from "./cart-parts";
import { ProductLink } from "./product-link";

export function SavedProducts() {
  const { saved, ready } = useStore();
  const { product } = useCatalogue();
  const [gone, setGone] = useState<{ id: string; at: number } | null>(null);

  return (
    <Panel
      title={ready ? `${saved.length} saved` : "Saved"}
      icon={Heart}
      note="Kept in this browser."
      actions={
        <Link href="/products" className="pill">
          All products
          <ArrowRight size={16} strokeWidth={2} />
        </Link>
      }
    >
      {/* Always on the page, so screen readers announce what appears in it. */}
      <div role="status">
        {gone && (
          <div className="mb-3 flex items-center justify-between gap-4 rounded-card bg-raised py-2.5 pr-2.5 pl-4 text-[15px]">
            {product(gone.id)?.name} removed
            <button
              type="button"
              onClick={() => {
                restoreSaved(gone.id, gone.at);
                setGone(null);
              }}
              className="pill pill-on"
            >
              <RotateCcw size={16} strokeWidth={2} />
              Undo
            </button>
          </div>
        )}
      </div>

      {ready && !saved.length && <Empty title="Tap the heart on any product to keep it here." />}
      {saved.length > 0 && (
        <ul className="divide-y divide-line overflow-clip rounded-card border border-line bg-card">
          <AnimatePresence initial={false} mode="popLayout">
            {saved.map((id, at) => {
              const p = product(id)!;
              const only = p.variants[0]!;
              return (
                <m.li key={id} layout="position" exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="flex flex-wrap items-center gap-x-5 gap-y-3 p-4">
                  <ProductLink slug={id} className="group flex min-w-0 flex-1 basis-[240px] items-center gap-4">
                    <Thumb id={id} className="size-20 rounded-[14px]" />
                    <span className="min-w-0">
                      <span className="block text-lg leading-snug font-bold tracking-tight underline-offset-4 group-hover:underline">{p.name}</span>
                      <span className="mt-0.5 block text-[15px] text-ink-2">{p.line}</span>
                    </span>
                  </ProductLink>
                  <div className="flex items-center gap-2 max-sm:w-full">
                    {hasChoices(p) || only.stock <= 0 ? (
                      <ProductLink slug={id} className="pill max-sm:flex-1">
                        {p.quote ? "Ask for a price" : hasChoices(p) ? "Choose options" : "Out of stock"}
                      </ProductLink>
                    ) : (
                      <button type="button" onClick={() => addToCart([{ id, variantId: only.id }])} className="pill max-sm:flex-1">
                        <ShoppingCart size={16} strokeWidth={2} />
                        Add to cart
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove ${p.name}`}
                      title="Remove"
                      onClick={() => {
                        toggleSaved(id);
                        setGone({ id, at });
                      }}
                      className="pill w-11 px-0 text-ink-2 hover:text-red-700"
                    >
                      <Trash2 size={16} strokeWidth={2} />
                    </button>
                  </div>
                </m.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </Panel>
  );
}
