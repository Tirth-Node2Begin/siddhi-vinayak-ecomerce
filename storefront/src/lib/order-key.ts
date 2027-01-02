import { uuid } from "./uuid";

/**
 * The key of the order that is being placed, until it is in: after a lost answer the same order must not be made twice,
 * also not from another tab. After an hour a press is a new order: nobody is still retrying then.
 */
const PENDING = "sv_order_key";
const HOUR = 60 * 60_000;
type Pending = { key: string; at: number };
/** For browsers that block storage. */
let here: Pending | null = null;

function stored(): Pending | null {
  try {
    return JSON.parse(localStorage.getItem(PENDING) ?? "null");
  } catch {
    return here;
  }
}

export function orderKey() {
  const last = stored();
  if (last?.key && Date.now() - last.at < HOUR) return last.key;
  here = { key: uuid(), at: Date.now() };
  try {
    localStorage.setItem(PENDING, JSON.stringify(here));
  } catch {
    // Blocked: `here` has it.
  }
  return here.key;
}

export function dropOrderKey() {
  here = null;
  try {
    localStorage.removeItem(PENDING);
  } catch {
    // Blocked: there is nothing to remove.
  }
}
