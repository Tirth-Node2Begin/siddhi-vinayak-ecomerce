"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Minus, Plus, ShoppingBag, Trash, TriangleExclamationPoint } from "lucide-react";

import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/store-format";
import { useCart } from "@/hooks/use-cart";
import { Button } from "@/components/store/ui/button";
import { Sheet, SheetContent } from "@/components/store/ui/sheet";
import { ProductPhoto } from "@/components/store/product-photo";
import { MAX_LINE_QUANTITY } from "@/shared/schemas/cart";
import type { CartLine, CartPreview } from "@/shared/types/cart";

type Fetched = { key: string; data?: CartPreview; error?: string };

/**
 * Prices the guest cart on the server whenever the drawer is open and the
 * items change. Prices are never read from the browser's storage.
 */
function useCartPreview(open: boolean, items: readonly { variantId: string; quantity: number }[]) {
  const key = JSON.stringify(items);
  const [fetched, setFetched] = useState<Fetched>({ key: "" });
  const [attempt, setAttempt] = useState(0);
  const { remove } = useCart();

  useEffect(() => {
    if (!open || items.length === 0) return;
    const controller = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch("/api/v1/store/cart/preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items }),
          signal: controller.signal,
          credentials: "same-origin",
        });
        const body = (await res.json()) as CartPreview | { error: { message: string } };
        if (!res.ok || "error" in body) {
          setFetched({ key, error: "error" in body ? body.error.message : "Could not load your cart." });
          return;
        }
        if (body.unavailable.length) remove(body.unavailable);
        setFetched({ key, data: body });
      } catch (err) {
        if ((err as Error).name !== "AbortError") setFetched({ key, error: "Could not load your cart. Check your connection." });
      }
    }, 120);
    return () => {
      controller.abort();
      clearTimeout(t);
    };
    // `key` stands in for `items`: refetch only when the contents change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key, attempt, remove]);

  const fresh = fetched.key === key;
  return {
    data: fetched.data,
    error: fresh ? fetched.error : undefined,
    loading: items.length > 0 && !fresh,
    retry: () => setAttempt((a) => a + 1),
  };
}

function Notice({ line }: { line: CartLine }) {
  if (!line.notice) return null;
  const text =
    line.notice.code === "OUT_OF_STOCK"
      ? "Now out of stock. Remove it to continue."
      : `Only ${line.notice.available} in stock. Quantity lowered.`;
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-[13px] font-semibold text-warning">
      <TriangleExclamationPoint className="size-4 flex-none" strokeWidth={1.75} aria-hidden />
      {text}
    </p>
  );
}

function QuantityStepper({ line }: { line: CartLine }) {
  const { setQuantity } = useCart();
  const max = line.notice?.code === "ONLY_N_LEFT" ? line.notice.available : MAX_LINE_QUANTITY;
  const btn =
    "grid size-9 place-items-center rounded-tag text-grey-700 transition-colors hover:bg-grey-100 disabled:pointer-events-none disabled:text-grey-300";
  return (
    <div className="inline-flex items-center rounded-control border border-border p-0.5" role="group" aria-label={`Quantity for ${line.productName}`}>
      <button
        type="button"
        className={btn}
        aria-label="Decrease quantity"
        disabled={line.quantity <= 1}
        onClick={() => setQuantity(line.variantId, line.quantity - 1)}
      >
        <Minus className="size-4" strokeWidth={2} aria-hidden />
      </button>
      <span className="min-w-9 text-center text-[15px] font-bold tabular" aria-live="polite">
        {line.quantity}
      </span>
      <button
        type="button"
        className={btn}
        aria-label="Increase quantity"
        disabled={line.quantity >= max}
        onClick={() => setQuantity(line.variantId, line.quantity + 1)}
      >
        <Plus className="size-4" strokeWidth={2} aria-hidden />
      </button>
    </div>
  );
}

function LineRow({ line }: { line: CartLine }) {
  const { remove, announce } = useCart();
  const href = `/product/${line.productSlug}?v=${encodeURIComponent(line.sku)}`;
  return (
    <li className="flex gap-4 py-4">
      <Link href={href} tabIndex={-1} aria-hidden className="relative size-[76px] flex-none overflow-hidden rounded-tag bg-grey-50">
        <ProductPhoto image={line.image} sizes="76px" compact />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-bold tracking-[0.04em] text-grey-500 uppercase">{line.brandName}</p>
        <Link href={href} className="line-clamp-2 text-[15px] leading-snug font-bold hover:underline">
          {line.productName}
        </Link>
        <p className="mt-0.5 text-[13px] text-grey-600">
          {line.optionName}: {line.variantLabel} · <span className="font-mono text-xs">{line.sku}</span>
        </p>
        <Notice line={line} />
        <div className="mt-2.5 flex items-center justify-between gap-3">
          {line.notice?.code === "OUT_OF_STOCK" ? (
            <span className="text-[13px] font-semibold text-grey-600">Out of stock</span>
          ) : (
            <QuantityStepper line={line} />
          )}
          <div className="text-right">
            <p className={cn("text-[15px] font-extrabold tabular", line.notice?.code === "OUT_OF_STOCK" && "text-grey-500")}>
              {formatMoney(line.lineTotalPaise)}
            </p>
            <p className="text-xs text-grey-500 tabular">
              {formatMoney(line.unitPrice.amountPaise)} {line.unitPrice.unitLabel}
            </p>
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => {
          remove([line.variantId]);
          announce(`${line.productName} removed from cart`);
        }}
        className="-mt-1 -mr-2 grid size-10 flex-none place-items-center self-start rounded-control text-grey-500 transition-colors hover:bg-grey-50 hover:text-danger"
        aria-label={`Remove ${line.productName}, ${line.variantLabel}`}
      >
        <Trash className="size-[18px]" strokeWidth={1.75} aria-hidden />
      </button>
    </li>
  );
}

function Skeleton() {
  return (
    <ul className="divide-y divide-border-soft px-5" aria-hidden>
      {[0, 1].map((i) => (
        <li key={i} className="flex gap-4 py-4">
          <span className="size-[76px] animate-pulse rounded-tag bg-grey-100" />
          <span className="flex-1 space-y-2.5 pt-1">
            <span className="block h-3 w-20 animate-pulse rounded bg-grey-100" />
            <span className="block h-4 w-4/5 animate-pulse rounded bg-grey-100" />
            <span className="block h-9 w-28 animate-pulse rounded-control bg-grey-100" />
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Right-hand cart drawer. Opens when an item is added (frontend.md §6.5). */
export function CartDrawer() {
  const { items, drawerOpen, setDrawerOpen, restoreFocus } = useCart();
  const { data, error, loading, retry } = useCartPreview(drawerOpen, items);
  const lines = items.length === 0 ? [] : (data?.lines ?? []);
  const blocked = lines.some((l) => l.notice?.code === "OUT_OF_STOCK");
  const title = items.length ? `Your cart (${items.length})` : "Your cart";

  return (
    <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
      <SheetContent
        side="right"
        title={title}
        description="Items in your cart, priced for you."
        onCloseAutoFocus={(e) => {
          // The drawer has no Radix trigger, so return focus ourselves.
          e.preventDefault();
          restoreFocus();
        }}
        onClickCapture={(e) => {
          // Close the drawer when any link inside it is followed.
          if ((e.target as HTMLElement).closest("a[href]")) setDrawerOpen(false);
        }}
      >
        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-8 text-center">
            <span className="grid size-16 place-items-center rounded-full bg-grey-50 text-grey-600">
              <ShoppingBag className="size-7" strokeWidth={1.75} aria-hidden />
            </span>
            <div>
              <p className="text-lg font-bold">Your cart is empty</p>
              <p className="mt-1 text-[15px] text-grey-600">Add lights, cables or fans to see them here.</p>
            </div>
            <Button asChild variant="dark" size="md">
              <Link href="/#bestsellers">Browse bestsellers</Link>
            </Button>
          </div>
        ) : (
          <>
            <div className="flex-1 overflow-y-auto" data-lenis-prevent>
              {error ? (
                <div className="m-5 rounded-control border border-danger/40 bg-danger-bg p-4 text-[15px] text-danger" role="alert">
                  <p className="font-semibold">{error}</p>
                  <button type="button" onClick={retry} className="mt-2 font-bold underline underline-offset-2">
                    Try again
                  </button>
                </div>
              ) : loading && !data ? (
                <Skeleton />
              ) : (
                <ul className={cn("divide-y divide-border-soft px-5 transition-opacity", loading && "opacity-60")} aria-busy={loading}>
                  {lines.map((line) => (
                    <LineRow key={line.variantId} line={line} />
                  ))}
                </ul>
              )}
            </div>
            <div className="border-t border-border-soft bg-surface px-5 pt-4 pb-[max(20px,env(safe-area-inset-bottom))]">
              <div className="flex items-baseline justify-between">
                <span className="text-[15px] font-semibold">Subtotal</span>
                <span className={cn("text-xl font-extrabold tabular", loading && "text-grey-500")}>
                  {data ? formatMoney(data.subtotalPaise) : "—"}
                </span>
              </div>
              <p className="mt-1 text-[13px] text-grey-500">
                {data?.displayMode === "PLUS_GST" ? "GST is added at checkout." : "Includes GST."} Delivery is worked out at
                checkout.
              </p>
              {blocked && <p className="mt-2 text-[13px] font-semibold text-warning">Remove out-of-stock items to check out.</p>}
              <div className="mt-4 grid gap-2.5">
                {blocked || loading || error ? (
                  <Button variant="action" size="lg" disabled className="w-full">
                    Checkout
                  </Button>
                ) : (
                  <Button asChild variant="action" size="lg" className="w-full">
                    <Link href="/checkout">Checkout</Link>
                  </Button>
                )}
                <Button asChild variant="secondary" size="md" className="w-full">
                  <Link href="/cart">View cart</Link>
                </Button>
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
