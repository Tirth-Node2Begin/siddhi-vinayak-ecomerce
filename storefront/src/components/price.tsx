import type { Variant } from "@/data/details";

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

export function Price({ variant: v, per, large }: { variant: Variant; per: string; large?: boolean }) {
  // Rounded down, so it never promises more than it gives.
  const off = v.mrp ? Math.floor(((v.mrp - v.price) / v.mrp) * 100) : 0;
  return (
    <div className="grid gap-1">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <b className={`font-extrabold tracking-[-0.02em] tabular-nums ${large ? "text-[32px] leading-[1.1]" : "text-lg sm:text-[21px]"}`}>{rupees(v.price)}</b>
        {off > 0 && (
          <>
            <s className="text-sm text-ink-3 tabular-nums">
              <span className="sr-only">MRP </span>
              {rupees(v.mrp!)}
            </s>
            <span className="text-sm font-bold text-green">{off}% off</span>
          </>
        )}
      </p>
      <p className="text-[12.5px] text-ink-3">Incl. GST · {per}</p>
    </div>
  );
}

/** Five or fewer counts as low. */
export const isLow = (v: Variant) => v.stock <= 5;

export function Stock({ variant: v }: { variant: Variant }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[14.5px] font-semibold ${isLow(v) ? "text-amber" : "text-green"}`}>
      <span aria-hidden className="size-[7px] rounded-full bg-current" />
      {isLow(v) ? `Only ${v.stock} left` : "In stock"}
    </span>
  );
}
