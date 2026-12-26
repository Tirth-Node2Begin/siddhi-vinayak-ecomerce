"use client";

import { createContext, use, useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";

import {
  addGuestItem,
  getGuestCart,
  getGuestCartOnServer,
  removeGuestItems,
  setGuestQuantity,
  subscribeGuestCart,
} from "@/lib/cart/guest-cart-store";
import type { CartItemInput } from "@/shared/schemas/cart";

type CartContextValue = {
  items: readonly CartItemInput[];
  /** Number of different items (lines) in the cart, shown on the badge. */
  count: number;
  /** Bumps every time something is added, to replay the badge animation. */
  addedTick: number;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  /** Puts focus back on the control that opened the drawer. */
  restoreFocus: () => void;
  add: (variantId: string, quantity: number, productName: string) => void;
  setQuantity: (variantId: string, quantity: number) => void;
  remove: (variantIds: string[]) => void;
  announce: (message: string) => void;
};

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const items = useSyncExternalStore(subscribeGuestCart, getGuestCart, getGuestCartOnServer);
  const [drawerOpen, setDrawerOpenState] = useState(false);
  const opener = useRef<HTMLElement | null>(null);

  const setDrawerOpen = useCallback((open: boolean) => {
    if (open && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      opener.current = document.activeElement;
    }
    setDrawerOpenState(open);
  }, []);

  const restoreFocus = useCallback(() => {
    const el = opener.current;
    opener.current = null;
    if (el?.isConnected) el.focus({ preventScroll: true });
  }, []);
  const [addedTick, setAddedTick] = useState(0);
  const [message, setMessage] = useState("");
  const clearTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const announce = useCallback((text: string) => {
    setMessage(text);
    clearTimeout(clearTimer.current);
    clearTimer.current = setTimeout(() => setMessage(""), 4000);
  }, []);

  const add = useCallback(
    (variantId: string, quantity: number, productName: string) => {
      addGuestItem(variantId, quantity);
      setAddedTick((t) => t + 1);
      announce(`${productName} added to cart`);
      setDrawerOpen(true);
    },
    [announce, setDrawerOpen],
  );

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      count: items.length,
      addedTick,
      drawerOpen,
      setDrawerOpen,
      restoreFocus,
      add,
      setQuantity: setGuestQuantity,
      remove: removeGuestItems,
      announce,
    }),
    [items, addedTick, drawerOpen, setDrawerOpen, restoreFocus, add, announce],
  );

  return (
    <CartContext value={value}>
      {children}
      <div aria-live="polite" role="status" className="sr-only">
        {message}
      </div>
    </CartContext>
  );
}

export function useCart(): CartContextValue {
  const ctx = use(CartContext);
  if (!ctx) throw new Error("useCart must be used inside <CartProvider>");
  return ctx;
}
