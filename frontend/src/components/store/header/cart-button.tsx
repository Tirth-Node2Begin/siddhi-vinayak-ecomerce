"use client";

import { ShoppingBag } from "lucide-react";

import { cn } from "@/lib/cn";
import { useCart } from "@/hooks/use-cart";

/** Cart button for the phone bottom bar. Opens the cart drawer. */
export function CartButton() {
  const { count, addedTick, setDrawerOpen } = useCart();
  const label = count === 0 ? "Cart, empty" : `Cart, ${count} ${count === 1 ? "item" : "items"}`;

  return (
    <button
      type="button"
      onClick={() => setDrawerOpen(true)}
      aria-label={label}
      className="relative flex flex-col items-center justify-center gap-[3px] text-[11px] font-semibold text-grey-600"
    >
      <span className="relative inline-flex">
        <ShoppingBag className="size-[22px]" strokeWidth={1.75} aria-hidden />
        {count > 0 && (
          <span
            key={addedTick}
            className={cn(
              "absolute -top-2 left-3 box-border h-5 min-w-5 rounded-full border-2 border-surface bg-red-600 px-[5px] text-center text-[11px] leading-4 font-bold text-white tabular",
              addedTick > 0 && "animate-bump",
            )}
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </span>
      Cart
    </button>
  );
}
