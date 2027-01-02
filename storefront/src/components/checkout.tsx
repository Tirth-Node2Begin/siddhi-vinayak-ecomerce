"use client";

import { ArrowRight, BadgeIndianRupee, Building2, Plus } from "lucide-react";
import * as m from "motion/react-m";
import Link from "next/link";
import { unstable_rethrow, useRouter } from "next/navigation";
import { useActionState, useState } from "react";

import { type FormState, placeOrder } from "@/lib/actions";
import { clearCart, useStore } from "@/lib/cart";
import type { Address } from "@/lib/orders";

import { AddressDialog, AddressLines, type Person } from "./address-form";
import { Slip } from "./cart-parts";
import { Field, Mistake, submitWith } from "./field";

/** Of the order that is being placed, until it is in: after a lost answer and a reload the same order must not be made twice. */
const PENDING = "sv_order_key";

export function Checkout({ addresses, business, gstin, person, orderKey }: { addresses: Address[]; business: string; gstin: string; person: Person; orderKey: string }) {
  const { cart, ready } = useStore();
  const router = useRouter();
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [gst, setGst] = useState(Boolean(gstin));
  const [placed, setPlaced] = useState(false);
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const key = sessionStorage.getItem(PENDING) ?? orderKey;
    sessionStorage.setItem(PENDING, key);
    form.set("key", key);
    let result: FormState;
    try {
      result = await placeOrder(prev, form);
    } catch (e) {
      unstable_rethrow(e);
      return { errors: { form: "The connection dropped. Press Place order again: you won't get it twice." }, values: Object.fromEntries(["note", "business", "gstin", "gst"].map((name) => [name, String(form.get(name) ?? "")])) };
    }
    // Used up. After an earlier try that did go through, the next press is a new order on purpose.
    if (result?.ok || result?.values.key === "used") sessionStorage.removeItem(PENDING);
    if (result?.ok) {
      setPlaced(true);
      clearCart();
      scrollTo({ top: 0, behavior: "instant" });
      router.push(`/account/orders/${result.ok}?placed=1`);
    }
    return result;
  }, null);
  const address = addresses.find((a) => a.id === picked) ?? addresses[0];

  if (!ready || placed) return <div className="min-h-svh" />;
  if (!cart.length) {
    return (
      <div className="wrap grid min-h-[80svh] content-center justify-items-start gap-6 pt-32">
        <h1 className="h-section">There is nothing to check out yet</h1>
        <Link href="/products" className="btn btn-red">
          See our products
        </Link>
      </div>
    );
  }

  return (
    <div className="wrap pt-32 pb-20 min-[960px]:pt-40 min-[960px]:pb-28">
      <h1 className="text-[clamp(2.25rem,1.6rem+2.6vw,4rem)] leading-none font-bold tracking-[-0.045em]">Checkout</h1>
      <form onSubmit={submitWith(action)} className="mt-8 grid items-start gap-6 min-[1060px]:grid-cols-[1fr_390px] min-[1060px]:gap-10">
        <input type="hidden" name="items" value={JSON.stringify(cart.map(({ id, variantId, qty, note }) => ({ id, variantId, qty, note })))} />

        <div className="divide-y divide-line rounded-band border border-line bg-panel">
          <fieldset className="p-5 min-[960px]:p-8">
            <legend className="float-left text-xl font-bold tracking-tight">Where should it go?</legend>
            <div className="clear-both grid gap-3 pt-5 sm:grid-cols-2">
              {addresses.map((a) => (
                <label key={a.id} className={`relative cursor-pointer rounded-card border bg-card p-5 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-ink ${address === a ? "border-ink shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-line hover:border-line-strong"}`}>
                  <input type="radio" name="address" value={a.id} checked={address === a} onChange={() => setPicked(a.id)} className="sr-only" />
                  <span className="flex items-center justify-between pb-2 font-bold">
                    {a.label}
                    <span className={`grid size-6 place-items-center rounded-full border ${address === a ? "border-ink" : "border-line-strong"}`}>
                      {address === a && <m.span layoutId="address-dot" className="chosen size-3 rounded-full bg-ink" />}
                    </span>
                  </span>
                  <AddressLines a={a} />
                </label>
              ))}
              <button type="button" onClick={() => setAdding(true)} className="flex min-h-24 items-center justify-center gap-2 rounded-card border border-dashed border-line-strong font-semibold text-ink-2 transition-colors hover:border-ink hover:text-ink">
                <Plus size={18} strokeWidth={2} />
                {addresses.length ? "Another address" : "Add a delivery address"}
              </button>
            </div>
            <Mistake role="alert" text={state?.errors.address} className="mt-3" />
          </fieldset>

          <div className="p-5 min-[960px]:p-8">
            <label className="flex cursor-pointer items-center justify-between gap-6">
              <span>
                <span className="block text-xl font-bold tracking-tight">Bill to a business</span>
                <span className="mt-1 block text-[15px] text-ink-2">Puts your GSTIN on the bill.</span>
              </span>
              <input type="checkbox" role="switch" name="gst" checked={gst} onChange={(e) => setGst(e.target.checked)} className="peer sr-only" />
              <span aria-hidden className={`flex h-8 w-14 flex-none items-center rounded-full p-1 transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ink forced-colors:border ${gst ? "chosen justify-end bg-ink" : "bg-card shadow-[inset_0_0_0_1px_var(--color-line-strong)]"}`}>
                <m.span layout transition={{ type: "spring", stiffness: 500, damping: 36 }} className={`size-6 rounded-full forced-colors:size-5.5 ${gst ? "bg-page" : "bg-ink-2 forced-colors:bg-[CanvasText]"}`} />
              </span>
            </label>
            {gst && (
              <m.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mt-5 grid gap-3.5 sm:grid-cols-2">
                <Field name="business" label="Business name" icon={Building2} autoComplete="organization" defaultValue={business} state={state} />
                <Field name="gstin" label="GSTIN" icon={BadgeIndianRupee} maxLength={15} autoCapitalize="characters" spellCheck={false} defaultValue={gstin} state={state} style={{ textTransform: "uppercase" }} />
              </m.div>
            )}
          </div>

          <div className="p-5 min-[960px]:p-8">
            <label htmlFor="note" className="text-xl font-bold tracking-tight">
              Anything we should know?
            </label>
            <textarea id="note" name="note" rows={3} maxLength={500} defaultValue={state?.values.note} placeholder="Unloading, site timings, a deadline (optional)" className="mt-4 block w-full resize-y rounded-2xl border border-line-strong bg-card p-4 placeholder:text-ink-3 focus-visible:border-ink focus-visible:shadow-[inset_0_0_0_1px_var(--color-ink)] focus-visible:outline-none!" />
          </div>
        </div>

        <div className="min-[1060px]:sticky min-[1060px]:top-28">
          <Slip title="Your order" items={cart.map((l) => ({ ...l, name: l.product.name, unit: l.product.unit }))}>
            <p className="text-[15px] leading-relaxed text-ink-2">No payment now. We confirm stock, price and delivery with you first, and you can cancel until we start packing.</p>
            <Mistake role="alert" box text={state?.errors.form} className="mt-4" />
            <button type="submit" disabled={pending || !address} className="btn btn-red group mt-5 min-h-14 w-full rounded-2xl text-base disabled:opacity-50">
              {pending ? "Placing your order" : address ? "Place order" : "Add an address first"}
              {address && <ArrowRight size={18} strokeWidth={2} className="transition-transform group-hover:translate-x-1" />}
            </button>
          </Slip>
        </div>
      </form>
      <AddressDialog address={adding ? "new" : null} person={person} onClose={() => setAdding(false)} onSaved={setPicked} />
    </div>
  );
}
