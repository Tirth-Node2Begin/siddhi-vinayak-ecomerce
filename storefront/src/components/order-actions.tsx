"use client";

import { RotateCcw } from "lucide-react";
import * as m from "motion/react-m";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";

import { cancelOrder, type FormState } from "@/lib/actions";
import { addToCart } from "@/lib/cart";
import { CANCEL_REASONS } from "@/lib/order-status";

import { Dialog } from "./dialog";
import { submitWith } from "./field";

export function OrderAgain({ items }: { items: { id: string; qty: number; note: string }[] }) {
  const router = useRouter();
  return (
    <button
      type="button"
      onClick={() => {
        addToCart(items, false);
        router.push("/cart");
      }}
      className="pill pill-on"
    >
      <RotateCcw size={16} strokeWidth={2} />
      Order again
    </button>
  );
}

export function CancelOrder({ number }: { number: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const result = await cancelOrder(prev, form);
    if (result?.ok) setOpen(false);
    return result;
  }, null);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="pill">
        Cancel order
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title={`Cancel ${number}?`} className="m-auto w-[min(460px,calc(100vw-24px))]">
        <form onSubmit={submitWith(action)} className="px-6 pb-6">
          <input type="hidden" name="number" value={number} />
          <fieldset>
            <legend className="text-ink-2">Tell us why.</legend>
            {CANCEL_REASONS.map((r, i) => (
              <label key={r} className="flex min-h-12 cursor-pointer items-center gap-3 border-t border-line first-of-type:mt-3">
                <input type="radio" name="reason" value={r} defaultChecked={i === 0} className="size-5 accent-red-600" />
                {r}
              </label>
            ))}
          </fieldset>
          {state?.errors.form && (
            <p role="alert" className="mt-3 text-sm text-red-400">
              {state.errors.form}
            </p>
          )}
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setOpen(false)} className="btn rounded-full border border-line-strong hover:bg-raised">
              Keep it
            </button>
            <button type="submit" disabled={pending} className="btn btn-red rounded-full disabled:opacity-60">
              {pending ? "One moment" : "Cancel order"}
            </button>
          </div>
        </form>
      </Dialog>
    </>
  );
}

/** Shown once, right after ordering. The tick draws itself. */
export function PlacedBanner({ number }: { number: string }) {
  return (
    <m.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: [0.2, 0, 0, 1] }} className="mb-4 flex items-center gap-5 rounded-band bg-ink p-6 text-page min-[960px]:gap-8 min-[960px]:p-10">
      <svg viewBox="0 0 64 64" fill="none" aria-hidden className="size-16 flex-none text-red-600 min-[960px]:size-24">
        <m.circle cx="32" cy="32" r="29" stroke="currentColor" strokeWidth="4" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.7, ease: "easeOut", delay: 0.15 }} />
        <m.path d="m20 33 8.5 8.5L45 24" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.4, ease: "easeOut", delay: 0.7 }} />
      </svg>
      <div role="status">
        <p className="text-[clamp(1.6rem,1.2rem+1.8vw,2.75rem)] leading-tight font-bold tracking-[-0.04em]">Your order is in</p>
        <p className="mt-1.5 max-w-[46ch] text-page/75">Keep {number} handy. We confirm stock, price and delivery with you before packing anything.</p>
      </div>
    </m.div>
  );
}
