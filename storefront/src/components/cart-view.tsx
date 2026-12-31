"use client";

import { ArrowRight, Trash2 } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Image from "next/image";
import Link from "next/link";

import { CATEGORIES } from "@/data/store";
import { removeLine, updateLine, useStore } from "@/lib/cart";

import { choicesOf, productOf, SaveButton, Slip, Stepper, Thumb } from "./cart-parts";

const h1 = "text-[clamp(2.5rem,1.6rem+3.6vw,5rem)] leading-none font-bold tracking-[-0.05em]";

export function CartView() {
  const { cart, ready } = useStore();

  if (!ready) return <div className="min-h-svh" />;
  if (!cart.length) return <Empty />;

  return (
    <div className="wrap pt-32 pb-20 min-[960px]:pt-44 min-[960px]:pb-28">
      <h1 className={h1}>Your cart</h1>
      <div className="mt-10 grid items-start gap-6 min-[1060px]:grid-cols-[1fr_390px] min-[1060px]:gap-10">
        <ul className="grid gap-3">
          <AnimatePresence initial={false} mode="popLayout">
            {cart.map((l) => {
              const p = productOf(l.id)!;
              const choices = choicesOf(l.id);
              return (
                <m.li key={l.key} layout exit={{ opacity: 0, x: -60 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }} className="grid grid-cols-[92px_1fr] gap-x-4 gap-y-4 rounded-band border border-line bg-panel p-3 sm:grid-cols-[168px_1fr] sm:gap-x-6">
                  <Link href={`/product/${l.id}`} aria-label={`Details of ${p.name}`} className="sm:row-span-2">
                    <Thumb id={l.id} className="size-[92px] rounded-card sm:size-[168px]" />
                  </Link>
                  <div className="flex min-w-0 items-start gap-2 pt-1 sm:pt-2">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-lg leading-snug font-bold tracking-tight sm:text-xl">{p.name}</h2>
                      <p className="mt-1 text-[15px] text-ink-2">{p.brand ?? p.line}</p>
                    </div>
                    <SaveButton id={l.id} className="max-sm:hidden" />
                    <button type="button" onClick={() => removeLine(l.key)} aria-label={`Remove ${p.name}`} className="grid size-11 flex-none place-items-center rounded-full text-ink-2 transition-colors hover:bg-white/10 hover:text-ink">
                      <Trash2 size={18} strokeWidth={1.75} />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 max-sm:col-span-2 sm:pr-2 sm:pb-2">
                    <Stepper value={l.qty} onChange={(qty) => updateLine(l.key, { qty })} label={p.name} unit={p.unit} />
                    <input
                      value={l.note}
                      onChange={(e) => updateLine(l.key, { note: e.target.value.slice(0, 200) })}
                      aria-label={`Details for ${p.name}`}
                      placeholder={choices ?? "Anything we should know? (optional)"}
                      className="h-[46px] min-w-0 flex-1 basis-[200px] rounded-full border border-line bg-card px-5 text-[15px] placeholder:text-ink-3 focus-visible:border-ink focus-visible:outline-none"
                    />
                  </div>
                </m.li>
              );
            })}
          </AnimatePresence>
        </ul>

        <div className="min-[1060px]:sticky min-[1060px]:top-28">
          <Slip title="Order summary" items={cart.map((l) => ({ ...l, name: productOf(l.id)!.name, unit: productOf(l.id)!.unit }))}>
            <p className="text-[15px] leading-relaxed text-page/75">We confirm stock, price and delivery with you after you order. Nothing is packed until you agree.</p>
            <Link href="/checkout" className="btn btn-red group mt-5 min-h-14 w-full rounded-2xl text-base">
              Go to checkout
              <ArrowRight size={18} strokeWidth={2} className="transition-transform group-hover:translate-x-1" />
            </Link>
            <Link href="/products" className="mt-2 flex min-h-11 items-center justify-center text-[15px] font-medium underline underline-offset-4">
              Add more products
            </Link>
          </Slip>
        </div>
      </div>
    </div>
  );
}

function Empty() {
  return (
    <div className="wrap pt-32 pb-20 min-[960px]:pt-44 min-[960px]:pb-28">
      <h1 className={h1}>Your cart is empty</h1>
      <p className="mt-5 text-lg text-ink-2">Pick a shelf to start from.</p>
      <ul className="mt-12 flex gap-2 max-md:flex-col md:h-[420px]">
        {CATEGORIES.map((c) => (
          <li key={c.slug} className="group/item flex-1 transition-[flex-grow] duration-500 ease-out-soft hover:grow-[1.9] focus-within:grow-[1.9]">
            <Link href={`/products?category=${c.slug}`} className="relative flex h-full min-h-24 items-end overflow-clip rounded-band p-5">
              <Image src={c.image} alt="" fill sizes="(min-width: 768px) 34vw, 100vw" style={{ objectPosition: c.position }} className="object-cover" />
              <span className="absolute inset-0 bg-[linear-gradient(to_top,rgb(22_22_22/0.9),rgb(22_22_22/0.15)_70%)]" />
              <span className="relative text-lg font-bold tracking-tight">{c.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
