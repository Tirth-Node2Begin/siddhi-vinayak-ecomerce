import { Ban, Check } from "lucide-react";

import { amount, isLow, type Product, unitName, type Variant } from "@/data/store";

/** Whole rupees stay short: "₹1,899", but "₹70.99". */
export const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

/** `card` gives the MRP a line of its own, so prices line up across a row of cards. There, `from` says that other sizes cost more. */
export function Price({ product: p, variant: v, large, card, from }: { product: Product; variant: Variant; large?: boolean; card?: boolean; from?: boolean }) {
  if (v.price === undefined) return null;
  // Rounded down, so it never promises more than it gives.
  const off = v.mrp && v.mrp > v.price ? Math.floor(((v.mrp - v.price) / v.mrp) * 100) : 0;
  return (
    <div className={`grid ${card ? "" : "gap-1"}`}>
      <p className={card ? "" : "flex flex-wrap items-baseline gap-x-2 gap-y-0.5"}>
        {from && <span className="text-sm font-semibold text-ink-2">From </span>}
        <b className={`font-extrabold tracking-[-0.02em] tabular-nums ${large ? "text-[32px] leading-[1.1]" : "text-lg sm:text-[21px]"} ${card ? "leading-7!" : ""}`}>{rupees(v.price)}</b>
        <span className={card ? "flex min-h-5 flex-wrap items-baseline gap-x-2 *:whitespace-nowrap" : "contents"}>
          {off > 0 && (
            <>
              <s className="text-sm text-ink-3 tabular-nums">
                <span className="sr-only">MRP </span>
                {rupees(v.mrp!)}
              </s>
              <span className="text-sm font-bold text-red-600">{off}% off</span>
            </>
          )}
        </span>
      </p>
      <p className="text-[12.5px] text-ink-3">{p.tax} · per {unitName(1, p.unit) === "m" ? "metre" : unitName(1, p.unit)}</p>
    </div>
  );
}

/**
 * The CRM says for each size when its stock counts as low. With `any` it speaks for all sizes together, where a number would mislead.
 * A check, a dot and a crossed circle: with only reds on the page, the shape has to tell them apart.
 */
export function Stock({ product: p, variant: v, any }: { product: Product; variant: Variant; any?: boolean }) {
  const out = v.stock <= 0;
  const low = !any && isLow(v);
  return (
    <span className={`inline-flex items-center gap-1.5 text-[14.5px] ${out ? "font-semibold text-ink-3" : low ? "font-bold text-red-600" : "font-semibold text-ink-2"}`}>
      {out ? <Ban size={15} strokeWidth={2.25} aria-hidden /> : low ? <span aria-hidden className="mx-[3px] size-[9px] rounded-full bg-current" /> : <Check size={15} strokeWidth={3} aria-hidden />}
      {out ? "Out of stock" : low ? `Only ${p.unit === "PIECE" ? v.stock : amount(v.stock, p.unit)} left` : "In stock"}
    </span>
  );
}
