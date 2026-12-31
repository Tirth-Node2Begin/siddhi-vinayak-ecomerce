import { cn } from "@/lib/cn";
import { formatMoney, percentOff } from "@/lib/store-format";
import type { ViewerPrice } from "@/shared/types/catalog";

/**
 * Every price state in one place so the wording is the same on every page
 * (frontend.md §6.4). It shows what the server decided; it never picks a
 * price itself. The price is always grey 900 — never red.
 */
export function PriceBlock({
  price,
  outOfStock = false,
  size = "compact",
  className,
}: {
  price: ViewerPrice;
  outOfStock?: boolean;
  size?: "compact" | "full";
  className?: string;
}) {
  const off = price.mrpPaise ? percentOff(price.amountPaise, price.mrpPaise) : 0;
  const tax = price.displayMode === "INCL_GST" ? "Incl. GST" : "+ GST";
  const big = size === "full" ? "text-[32px] leading-[1.1]" : "text-[21px] max-sm:text-lg";

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      {price.isTradePrice && (
        <span className="self-start rounded-[4px] bg-neutral-bg px-1.5 py-0.5 text-xs font-semibold text-neutral">Trade price</span>
      )}
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <b className={cn("font-extrabold tracking-[-0.02em] tabular", big, outOfStock ? "text-grey-500" : "text-grey-900")}>
          {formatMoney(price.amountPaise)}
        </b>
        {price.isTradePrice && <span className="text-sm font-semibold text-grey-600">+ GST</span>}
        {price.mrpPaise !== undefined && off > 0 && (
          <>
            <s className="text-sm text-grey-500 tabular">
              <span className="sr-only">MRP </span>
              {formatMoney(price.mrpPaise)}
            </s>
            <span className="text-sm font-bold text-success">{off}% off</span>
          </>
        )}
      </p>
      <p className="text-[12.5px] text-grey-500">
        {price.isTradePrice ? price.unitLabel : `${tax} · ${price.unitLabel}`}
        {price.retailComparePaise !== undefined && <> · Retail {formatMoney(price.retailComparePaise)}</>}
      </p>
    </div>
  );
}
