/** Stages from docs/info.md 5.5. Safe to import in the browser. */
export const STEPS = [
  { id: "placed", label: "Placed", text: "We check stock and confirm the price with you." },
  { id: "confirmed", label: "Confirmed", text: "Price agreed and goods set aside." },
  { id: "packed", label: "Packed", text: "Packed at our shop in Palsana." },
  { id: "dispatched", label: "Dispatched", text: "On the way to your address." },
  { id: "delivered", label: "Delivered", text: "Handed over at your address." },
] as const;
export type Status = (typeof STEPS)[number]["id"] | "cancelled";

export const stepOf = (status: Status) => STEPS.findIndex((s) => s.id === status);
export const statusLabel = (status: Status) => STEPS.find((s) => s.id === status)?.label ?? "Cancelled";
/** Still on its way: not delivered and not cancelled. */
export const isOpen = (status: Status) => status !== "delivered" && status !== "cancelled";
/** The buyer can cancel until packing starts (info.md 5.5). */
export const canCancel = (status: Status) => status === "placed" || status === "confirmed";

export const CANCEL_REASONS = ["Ordered by mistake", "Need different products or sizes", "Found it elsewhere", "No longer needed"];
export const MAX_QTY = 9999;
