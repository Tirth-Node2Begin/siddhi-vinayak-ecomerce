import { cn } from "@/lib/cn";
import type { StockState } from "@/shared/types/catalog";

/** "In stock" (green) · "Only 3 left" (amber) · "Out of stock" (grey on the store). */
export function StockLine({ stock, className }: { stock: StockState; className?: string }) {
  const { text, tone } =
    stock.state === "IN_STOCK"
      ? { text: "In stock", tone: "text-success" }
      : stock.state === "LOW_STOCK"
        ? { text: `Only ${stock.available} left`, tone: "text-warning" }
        : { text: "Out of stock", tone: "text-grey-600" };
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] font-semibold", tone, className)}>
      <span aria-hidden className="size-[7px] rounded-full bg-current" />
      {text}
    </span>
  );
}
