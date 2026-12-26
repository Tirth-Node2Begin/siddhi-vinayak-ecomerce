import { STATES } from "./constants";

const GSTIN_FORMAT = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const DIGITS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Checks the format, the state code and the check digit (backend.md §7.11). */
export function isValidGstin(gstin: string): boolean {
  if (!GSTIN_FORMAT.test(gstin) || !(gstin.slice(0, 2) in STATES)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const product = DIGITS.indexOf(gstin[i]) * (i % 2 === 0 ? 1 : 2);
    sum += Math.floor(product / 36) + (product % 36);
  }
  return DIGITS[(36 - (sum % 36)) % 36] === gstin[14];
}
