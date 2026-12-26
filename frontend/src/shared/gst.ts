/**
 * GST maths shared by the store, the CRM and the API (backend.md §7.1–7.2).
 * Money is whole paise; rates are basis points (1800 = 18%).
 */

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
