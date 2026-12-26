import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Store = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void; removeItem: (k: string) => void };

function installWindow(localStorage: Store) {
  vi.stubGlobal("window", { localStorage, addEventListener: () => {}, removeEventListener: () => {} });
}

describe("guest cart store", () => {
  beforeEach(() => vi.resetModules());
  afterEach(() => vi.unstubAllGlobals());

  it("keeps only variant ids and quantities, and merges repeats", async () => {
    const data = new Map<string, string>();
    installWindow({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) });
    const store = await import("@/lib/cart/guest-cart-store");
    store.addGuestItem("v_a", 2);
    store.addGuestItem("v_a", 3);
    store.addGuestItem("v_b");
    expect(store.getGuestCart()).toEqual([
      { variantId: "v_a", quantity: 5 },
      { variantId: "v_b", quantity: 1 },
    ]);
    expect(data.get("sv_guest_cart")).toBe('[{"variantId":"v_a","quantity":5},{"variantId":"v_b","quantity":1}]');
  });

  it("drops tampered entries when reading storage", async () => {
    const raw = JSON.stringify([{ variantId: "v_a", quantity: 1, pricePaise: 1 }, { variantId: "<x>", quantity: 1 }, { variantId: "v_b", quantity: -4 }]);
    installWindow({ getItem: () => raw, setItem: () => {}, removeItem: () => {} });
    const store = await import("@/lib/cart/guest-cart-store");
    expect(store.getGuestCart()).toEqual([{ variantId: "v_a", quantity: 1 }]);
  });

  it("keeps the cart in memory when storage is blocked", async () => {
    installWindow({
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
      removeItem: () => {
        throw new Error("blocked");
      },
    });
    const store = await import("@/lib/cart/guest-cart-store");
    store.addGuestItem("v_a", 1);
    expect(store.getGuestCart()).toEqual([{ variantId: "v_a", quantity: 1 }]);
    store.addGuestItem("v_a", 1);
    expect(store.getGuestCart()).toEqual([{ variantId: "v_a", quantity: 2 }]);
  });

  it("keeps the cart in memory when storage is full", async () => {
    const data = new Map<string, string>([["sv_guest_cart", '[{"variantId":"v_old","quantity":1}]']]);
    installWindow({
      getItem: (k) => data.get(k) ?? null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
      removeItem: () => {},
    });
    const store = await import("@/lib/cart/guest-cart-store");
    store.addGuestItem("v_new", 1);
    expect(store.getGuestCart()).toEqual([
      { variantId: "v_old", quantity: 1 },
      { variantId: "v_new", quantity: 1 },
    ]);
  });
});
