"use client";

import { useMemo, useSyncExternalStore } from "react";

import { type Product, type Variant, variantLabel } from "@/data/store";

import { useCatalogue } from "./catalogue-context";
import { MAX_QTY } from "./order-status";

/** `id` is the product's slug and `variantId` the CRM's id of the size or colour. Names, prices and stock always come from the catalogue. */
export type Line = { key: string; id: string; variantId: string; qty: number; note: string };
export type CartLine = Line & { product: Product; variant: Variant; label: string };
type Store = { cart: Line[]; saved: string[]; drawer: boolean };

/**
 * Cart and saved products, kept in this browser so visitors can fill a cart before logging in.
 * shortcut: not synced between devices; the website API would have to keep carts too (docs/website-crm-integration-plan.md).
 */
const KEY = "sv_store";
const EMPTY: Store = { cart: [], saved: [], drawer: false };
let store: Store | undefined;
const listeners = new Set<() => void>();

function read(): Store {
  if (!store) {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      store = { cart: (raw.cart ?? []).filter((l: Line) => l.id && l.qty > 0), saved: raw.saved ?? [], drawer: false };
    } catch {
      store = { ...EMPTY };
    }
  }
  return store;
}
function write(patch: Partial<Store>) {
  store = { ...read(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify({ cart: store.cart, saved: store.saved }));
  } catch {
    // Storage is full or blocked: the cart still works until the tab closes.
  }
  listeners.forEach((l) => l());
}
function subscribe(listener: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return;
    store = undefined;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * `ready` is false until the browser's copy and the catalogue are read, so pages can hold back "Your cart is empty".
 * `gone` holds the lines whose product or size has left the shop, or is now sold by quote only.
 */
export function useStore() {
  const s = useSyncExternalStore(subscribe, read, () => EMPTY);
  const { product: find, ready } = useCatalogue();
  return useMemo(() => {
    if (!ready) return { cart: [], gone: [], saved: [], drawer: s.drawer, ready: false, count: 0 };
    const cart: CartLine[] = [];
    const gone: Line[] = [];
    for (const line of s.cart) {
      const product = find(line.id);
      const variant = product && !product.quote && product.variants.find((v) => v.id === line.variantId);
      if (variant) cart.push({ ...line, product, variant, label: variantLabel(product, variant) });
      else gone.push(line);
    }
    return { cart, gone, saved: s.saved.filter(find), drawer: s.drawer, ready: s !== EMPTY, count: cart.length };
  }, [s, find, ready]);
}

const clamp = (n: number) => Math.min(MAX_QTY, Math.max(1, Math.floor(n) || 1));

/** The same product with another size or colour becomes its own line. */
export function addToCart(items: { id: string; variantId: string; qty?: number; note?: string }[], openDrawer = true) {
  const cart = [...read().cart];
  for (const { id, variantId, qty = 1, note = "" } of items) {
    const at = cart.findIndex((l) => l.variantId === variantId && l.note === note);
    if (at >= 0) cart[at] = { ...cart[at]!, qty: clamp(cart[at]!.qty + qty) };
    else cart.push({ key: Math.random().toString(36).slice(2), id, variantId, qty: clamp(qty), note });
  }
  write({ cart, drawer: openDrawer });
}
export const updateLine = (key: string, patch: { qty?: number; note?: string }) =>
  write({ cart: read().cart.map((l) => (l.key === key ? { ...l, ...patch, qty: clamp(patch.qty ?? l.qty) } : l)) });
export const removeLine = (key: string) => write({ cart: read().cart.filter((l) => l.key !== key) });
export const removeLines = (lines: Line[]) => write({ cart: read().cart.filter((l) => !lines.some((x) => x.key === l.key)) });
export const clearCart = () => write({ cart: [], drawer: false });
/** What someone wrote for their own order is not for whoever uses this browser next. */
export const clearNotes = () => write({ cart: read().cart.map((l) => ({ ...l, note: "" })) });
export const setDrawer = (drawer: boolean) => write({ drawer });
/** Undo for a removed product: puts it back where it was in the list. */
export const restoreSaved = (id: string, at: number) => write({ saved: read().saved.includes(id) ? read().saved : read().saved.toSpliced(at, 0, id) });
export const toggleSaved = (id: string) => write({ saved: read().saved.includes(id) ? read().saved.filter((x) => x !== id) : [id, ...read().saved] });
