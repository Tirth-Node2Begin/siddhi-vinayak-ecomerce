import { cache } from "react";

import { STATES } from "@/data/states";
import type { Unit } from "@/data/store";

import { api, Refused } from "./api";
import type { Status } from "./order-status";

export type Address = { id: string; label: string; name: string; mobile: string; line: string; city: string; state: string; pincode: string; isDefault: boolean };
/** Where an order goes: a copy from the day it was placed. */
export type Place = Pick<Address, "name" | "mobile" | "line" | "city" | "state" | "pincode">;
export type Item = { id: string; variantId: string; name: string; label: string; qty: number; unit?: Unit; note: string };
export type Order = { number: string; status: Status; placedAt: string; canCancel: boolean; items: Item[]; address: Place; business: string; gstin: string; note: string; log: { status: Status; at: string; note?: string }[] };

/* What the API answers: BuyerAccountService.php and OrderQueryService.php. It only ever gives a buyer their own rows. */
type RawAddress = { id: string; label: string | null; contactName: string; mobile: string; line1: string; line2: string | null; landmark: string | null; city: string; stateCode: string; pincode: string; isDefault: boolean };
type RawOrder = {
  orderNumber: string;
  status: string;
  placedAt: string;
  shipName: string;
  shipMobile: string;
  shipLine1: string;
  shipLine2: string | null;
  shipLandmark: string | null;
  shipCity: string;
  shipStateCode: string;
  shipPincode: string;
  invoiceGstin: string | null;
  invoiceBusinessName: string | null;
  customerNote: string | null;
  canCancel: boolean;
  items: { productSlug: string; variantId: string; productName: string; variantLabel: string; unit: Unit; quantity: number; note: string | null }[];
  events: { status: string; at: string; note: string | null }[];
};

const oneLine = (...parts: (string | null)[]) => parts.filter(Boolean).join(", ");
const stateName = (code: string) => STATES[code] ?? code;

/** The default one first. */
export const getAddresses = cache(async () =>
  (await api<RawAddress[]>("GET", "/account/addresses")).map(
    (a): Address => ({ id: a.id, label: a.label ?? "Address", name: a.contactName, mobile: a.mobile, line: oneLine(a.line1, a.line2, a.landmark), city: a.city, state: stateName(a.stateCode), pincode: a.pincode, isDefault: a.isDefault }),
  ),
);

/** The website shows five steps; the CRM has two more. */
const toStatus = (status: string): Status => {
  if (status === "OUT_FOR_DELIVERY") return "dispatched";
  return status === "AWAITING_PAYMENT" ? "placed" : (status.toLowerCase() as Status);
};

function toOrder(o: RawOrder): Order {
  const log = o.events.filter((e) => e.status !== "OUT_FOR_DELIVERY" && e.status !== "AWAITING_PAYMENT").map((e) => ({ status: toStatus(e.status), at: e.at, note: e.note ?? undefined }));
  return {
    number: o.orderNumber,
    status: toStatus(o.status),
    placedAt: o.placedAt,
    canCancel: o.canCancel,
    items: o.items.map((i) => ({ id: i.productSlug, variantId: i.variantId, name: i.productName, label: i.variantLabel, qty: i.quantity, unit: i.unit, note: i.note ?? "" })),
    address: { name: o.shipName, mobile: o.shipMobile, line: oneLine(o.shipLine1, o.shipLine2, o.shipLandmark), city: o.shipCity, state: stateName(o.shipStateCode), pincode: o.shipPincode },
    business: o.invoiceBusinessName ?? "",
    gstin: o.invoiceGstin ?? "",
    note: o.customerNote ?? "",
    log,
  };
}

/** The newest first. */
export const getOrders = cache(async () => (await api<RawOrder[]>("GET", "/account/orders")).map(toOrder));

export async function getOrder(number: string): Promise<Order | undefined> {
  if (!/^SV-\d{4,9}$/.test(number)) return undefined;
  try {
    return toOrder(await api<RawOrder>("GET", `/account/orders/${number}`));
  } catch (e) {
    if (e instanceof Refused && e.status === 404) return undefined;
    throw e;
  }
}
