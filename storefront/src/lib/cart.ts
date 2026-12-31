"use client";

import { useSyncExternalStore } from "react";

import { PRODUCTS } from "@/data/store";

import { MAX_QTY } from "./order-status";

export type Line = { key: string; id: string; qty: number; note: string };
type Store = { cart: Line[]; saved: string[]; drawer: boolean };

/**
 * Cart and saved products, kept in this browser so visitors can fill a cart before logging in.
 * ponytail: not synced between devices; move to /api/v1/store/cart once the PHP API exists.
 */
const KEY = "sv_store";
const EMPTY: Store = { cart: [], saved: [], drawer: false };
let store: Store | undefined;
const listeners = new Set<() => void>();
const known = (id: string) => PRODUCTS.some((p) => p.id === id);

function read(): Store {
  if (!store) {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
      store = { cart: (raw.cart ?? []).filter((l: Line) => known(l.id) && l.qty > 0), saved: (raw.saved ?? []).filter(known), drawer: false };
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

/** `ready` is false until the browser's copy is read, so pages can hold back "Your cart is empty". */
export function useStore() {
  const s = useSyncExternalStore(subscribe, read, () => EMPTY);
  return { ...s, ready: s !== EMPTY, count: s.cart.length };
}

const clamp = (n: number) => Math.min(MAX_QTY, Math.max(1, Math.floor(n) || 1));

/** The same product with another size or colour becomes its own line. */
export function addToCart(items: { id: string; qty?: number; note?: string }[], openDrawer = true) {
  const cart = [...read().cart];
  for (const { id, qty = 1, note = "" } of items) {
    if (!known(id)) continue;
    const at = cart.findIndex((l) => l.id === id && l.note === note);
    if (at >= 0) cart[at] = { ...cart[at]!, qty: clamp(cart[at]!.qty + qty) };
    else cart.push({ key: Math.random().toString(36).slice(2), id, qty: clamp(qty), note });
  }
  write({ cart, drawer: openDrawer });
}
export const updateLine = (key: string, patch: { qty?: number; note?: string }) =>
  write({ cart: read().cart.map((l) => (l.key === key ? { ...l, ...patch, qty: clamp(patch.qty ?? l.qty) } : l)) });
export const removeLine = (key: string) => write({ cart: read().cart.filter((l) => l.key !== key) });
export const clearCart = () => write({ cart: [], drawer: false });
export const setDrawer = (drawer: boolean) => write({ drawer });
/** Undo for a removed product: puts it back where it was in the list. */
export const restoreSaved = (id: string, at: number) => write({ saved: read().saved.includes(id) ? read().saved : read().saved.toSpliced(at, 0, id) });
export const toggleSaved = (id: string) => write({ saved: read().saved.includes(id) ? read().saved.filter((x) => x !== id) : [id, ...read().saved] });
