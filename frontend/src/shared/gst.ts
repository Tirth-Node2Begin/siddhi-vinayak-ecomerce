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

// Money is whole paise; rates are basis points (1800 = 18%): backend.md §7.1–7.2

/** Round half up for non-negative values. */
export function roundHalfUp(n: number): number {
  return Math.floor(n + 0.5);
}

/** Price including GST from a GST-exclusive price. */
export function inclGst(exPaise: number, gstRateBp: number): number {
  return exPaise + roundHalfUp((exPaise * gstRateBp) / 10000);
}

/**
 * GST-exclusive price for a typed GST-inclusive figure (the CRM
 * "Enter incl. GST" helper). Picks ex₀−1, ex₀ or ex₀+1 when one of them
 * gives back exactly the typed figure; otherwise returns ex₀ with exact=false.
 */
export function exFromIncl(inclPaise: number, gstRateBp: number): { exPaise: number; exact: boolean } {
  const ex0 = Math.round((inclPaise * 10000) / (10000 + gstRateBp));
  for (const candidate of [ex0, ex0 - 1, ex0 + 1]) {
    if (candidate >= 0 && inclGst(candidate, gstRateBp) === inclPaise) {
      return { exPaise: candidate, exact: true };
    }
  }
  return { exPaise: ex0, exact: false };
}
