import { cartItemSchema, MAX_CART_LINES, MAX_LINE_QUANTITY, type CartItemInput } from "@/shared/schemas/cart";

/**
 * Guest cart in localStorage (frontend.md §11.3). It holds ONLY
 * { variantId, quantity } — never prices. Prices come from the server.
 */
const KEY = "sv_guest_cart";
const EMPTY: readonly CartItemInput[] = Object.freeze([]);

const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cachedItems: readonly CartItemInput[] = EMPTY;
/** Set when storage can't be written (blocked or full); then memory is the cart. */
let memoryCart: readonly CartItemInput[] | null = null;

function parse(raw: string | null): readonly CartItemInput[] {
  if (!raw) return EMPTY;
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return EMPTY;
    const items: CartItemInput[] = [];
    for (const entry of data.slice(0, MAX_CART_LINES)) {
      const ok = cartItemSchema.safeParse(entry);
      if (ok.success) items.push(ok.data);
    }
    return items;
  } catch {
    return EMPTY;
  }
}

function read(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null; // storage blocked (private mode, policy)
  }
}

export function getGuestCart(): readonly CartItemInput[] {
  if (memoryCart) return memoryCart;
  const raw = read();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cachedItems = parse(raw);
  }
  return cachedItems;
}

export function getGuestCartOnServer(): readonly CartItemInput[] {
  return EMPTY;
}

function write(items: CartItemInput[]) {
  const clean = items.map(({ variantId, quantity }) => ({ variantId, quantity }));
  try {
    if (clean.length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(clean));
    memoryCart = null;
  } catch {
    // Storage full or blocked: keep the cart in memory for this visit.
    memoryCart = Object.freeze(clean);
  }
  listeners.forEach((l) => l());
}

export function subscribeGuestCart(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY || e.key === null) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const clamp = (n: number) => Math.max(1, Math.min(MAX_LINE_QUANTITY, Math.trunc(n)));

export function addGuestItem(variantId: string, quantity = 1) {
  const items = [...getGuestCart()];
  const i = items.findIndex((it) => it.variantId === variantId);
  if (i >= 0) items[i] = { variantId, quantity: clamp(items[i].quantity + quantity) };
  else if (items.length < MAX_CART_LINES) items.push({ variantId, quantity: clamp(quantity) });
  write(items);
}

export function setGuestQuantity(variantId: string, quantity: number) {
  write(getGuestCart().map((it) => (it.variantId === variantId ? { variantId, quantity: clamp(quantity) } : it)));
}

export function removeGuestItems(variantIds: string[]) {
  if (variantIds.length === 0) return;
  const drop = new Set(variantIds);
  write(getGuestCart().filter((it) => !drop.has(it.variantId)));
}
