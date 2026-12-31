"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

import { removeLine, setDrawer, updateLine, useStore } from "@/lib/cart";

import { productOf, Stepper, Thumb } from "./cart-parts";
import { Dialog } from "./dialog";

/** Slides in when something is added, from any page. */
export function CartDrawer() {
  const { cart, drawer } = useStore();
  const path = usePathname();
  useEffect(() => setDrawer(false), [path]);

  return (
    <Dialog open={drawer} onClose={() => drawer && setDrawer(false)} title="Your cart" className="from-right top-3 right-3 bottom-3 left-auto m-0 h-auto max-h-none w-[min(440px,calc(100vw-24px))]">
      {cart.length ? (
        <>
          <ul className="flex-1 overflow-y-auto px-6">
            {cart.map((l) => (
              <li key={l.key} className="flex gap-4 border-t border-line py-5 first:border-0 first:pt-2">
                <Thumb id={l.id} className="size-20 rounded-[16px]" />
                <div className="min-w-0 flex-1">
                  <p className="leading-snug font-semibold">{productOf(l.id)?.name}</p>
                  {l.note && <p className="mt-0.5 text-sm break-words text-ink-2">{l.note}</p>}
                  <div className="mt-3 flex items-center justify-between">
                    <Stepper value={l.qty} onChange={(qty) => updateLine(l.key, { qty })} label={productOf(l.id)?.name ?? ""} unit={productOf(l.id)?.unit} />
                    <button type="button" onClick={() => removeLine(l.key)} className="min-h-11 rounded-full px-3 text-sm text-ink-2 underline underline-offset-4 hover:text-ink">
                      Remove
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
          <div className="grid grid-cols-2 gap-2 border-t border-line p-4">
            <Link href="/cart" onClick={() => setDrawer(false)} className="btn border border-line-strong hover:bg-raised">
              View cart
            </Link>
            <Link href="/checkout" onClick={() => setDrawer(false)} className="btn btn-red">
              Checkout
            </Link>
          </div>
        </>
      ) : (
        <div className="m-auto grid justify-items-center gap-5 p-8 text-center">
          <p className="text-xl font-bold tracking-tight">Your cart is empty.</p>
          <Link href="/products" onClick={() => setDrawer(false)} className="btn btn-red">
            See our products
          </Link>
        </div>
      )}
    </Dialog>
  );
}
