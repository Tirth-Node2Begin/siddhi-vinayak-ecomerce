"use client";

import { amount } from "@/data/store";
import { type CartLine, removeLines, useStore } from "@/lib/cart";

import { Mistake } from "./field";

/** Says so when products left the shop after they were put in the cart, instead of dropping them without a word. */
export function Gone({ className = "" }: { className?: string }) {
  const { gone } = useStore();
  if (!gone.length) return null;
  return (
    <div role="status" className={`flex flex-wrap items-center justify-between gap-3 rounded-card border border-line-strong bg-card py-2.5 pr-2.5 pl-4 text-[15px] ${className}`}>
      {gone.length === 1 ? "1 product in your cart can't be ordered here any more. We left it out." : `${gone.length} products in your cart can't be ordered here any more. We left them out.`}
      <button type="button" onClick={() => removeLines(gone)} className="pill">
        OK
      </button>
    </div>
  );
}

/** Under a line that asks for more than there is now. */
export function Short({ line: { product, variant, qty } }: { line: CartLine }) {
  if (qty <= variant.stock) return null;
  return <Mistake className="mt-1 w-full" text={variant.stock > 0 ? `You asked for ${amount(qty, product.unit).replace("× ", "")}. We have ${amount(variant.stock, product.unit).replace("× ", "")} now.` : "Out of stock now. Remove it to go on."} />;
}
