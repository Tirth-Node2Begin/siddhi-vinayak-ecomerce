import { type Unit, variantLabel } from "@/data/store";

import { getCatalogue } from "./catalogue";
import { db } from "./db";
import { canCancel, MAX_QTY, type Status } from "./order-status";

export type Address = { id: number; label: string; name: string; mobile: string; line: string; city: string; state: string; pincode: string; is_default: number };
export type Item = { id: string; variantId: string; name: string; label: string; qty: number; unit?: Unit; note: string };
type Event = { status: Status; at: string; note?: string };
export type Order = { number: string; status: Status; items: Item[]; address: Omit<Address, "id" | "is_default">; business: string; gstin: string; note: string; log: Event[] };

/* Every query carries the user's id, so nobody can reach another account's rows by changing a number. */

export const getAddresses = (user: number) =>
  db().prepare("SELECT id, label, name, mobile, line, city, state, pincode, is_default FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id").all(user).map((a) => ({ ...a })) as unknown as Address[];

export function saveAddress(user: number, id: number, a: Omit<Address, "id" | "is_default">, makeDefault: boolean) {
  const fields = [a.label, a.name, a.mobile, a.line, a.city, a.state, a.pincode];
  if (id) db().prepare("UPDATE addresses SET label = ?, name = ?, mobile = ?, line = ?, city = ?, state = ?, pincode = ? WHERE id = ? AND user_id = ?").run(...fields, id, user);
  else id = Number(db().prepare("INSERT INTO addresses (label, name, mobile, line, city, state, pincode, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?)").run(...fields, user).lastInsertRowid);
  if (makeDefault || getAddresses(user).every((x) => !x.is_default)) setDefaultAddress(user, id);
  return id;
}

export const setDefaultAddress = (user: number, id: number) =>
  db().prepare("UPDATE addresses SET is_default = (id = ?1) WHERE user_id = ?2 AND EXISTS (SELECT 1 FROM addresses WHERE id = ?1 AND user_id = ?2)").run(id, user);

export function removeAddress(user: number, id: number) {
  db().prepare("DELETE FROM addresses WHERE id = ? AND user_id = ?").run(id, user);
  const rest = getAddresses(user);
  if (rest[0] && !rest[0].is_default) setDefaultAddress(user, rest[0].id);
}

const toOrder = (r: Record<string, unknown>): Order => ({
  number: `SV-${1000 + Number(r.id)}`,
  status: r.status as Status,
  items: JSON.parse(r.items as string),
  address: JSON.parse(r.address as string),
  business: r.business as string,
  gstin: r.gstin as string,
  note: r.note as string,
  log: JSON.parse(r.log as string),
});
const toId = (number: string) => (/^SV-\d{4,9}$/.test(number) ? Number(number.slice(3)) - 1000 : 0);

export const getOrders = (user: number) => db().prepare("SELECT * FROM orders WHERE user_id = ? ORDER BY id DESC").all(user).map(toOrder);

export function getOrder(user: number, number: string) {
  const row = db().prepare("SELECT * FROM orders WHERE id = ? AND user_id = ?").get(toId(number), user);
  return row && toOrder(row);
}

/**
 * The browser only sends ids, quantities and notes. Names, sizes and stock come from the CRM's catalogue.
 * Null when any line can't be ordered as it stands, so nobody gets an order with something silently missing.
 */
export async function cleanItems(json: string): Promise<Item[] | null> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(raw) || raw.length > 50) return null;
  const { products } = await getCatalogue();
  const items = raw.flatMap((x): Item[] => {
    const product = products.find((p) => p.id === x?.id && !p.quote);
    const variant = product?.variants.find((v) => v.id === x.variantId);
    const qty = Math.floor(Number(x?.qty));
    return product && variant && qty >= 1 && qty <= Math.min(MAX_QTY, variant.stock) ? [{ id: product.id, variantId: variant.id, name: product.name, label: variantLabel(product, variant), qty, unit: product.unit, note: String(x.note ?? "").trim().slice(0, 200) }] : [];
  });
  return items.length === raw.length ? items : null;
}

/** `key` is made once per checkout page, so pressing the button twice still gives one order. */
export function createOrder(user: number, key: string, o: Pick<Order, "items" | "address" | "business" | "gstin" | "note">) {
  const log: Event[] = [{ status: "placed", at: new Date().toISOString() }];
  db()
    .prepare("INSERT INTO orders (user_id, key, items, address, business, gstin, note, log) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (key) DO NOTHING")
    .run(user, key, JSON.stringify(o.items), JSON.stringify(o.address), o.business, o.gstin, o.note, JSON.stringify(log));
  const row = db().prepare("SELECT id FROM orders WHERE key = ? AND user_id = ?").get(key, user);
  return row && `SV-${1000 + Number(row.id)}`;
}

export function cancelOrder(user: number, number: string, reason: string) {
  const order = getOrder(user, number);
  if (!order || !canCancel(order.status)) return false;
  const log = [...order.log, { status: "cancelled", at: new Date().toISOString(), note: reason }];
  // The status is checked again in the update, in case staff packed it a moment ago.
  return db().prepare("UPDATE orders SET status = 'cancelled', log = ? WHERE id = ? AND user_id = ? AND status = ?").run(JSON.stringify(log), toId(number), user, order.status).changes === 1;
}
