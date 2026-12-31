const inrWhole = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const inrExact = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats whole paise as Indian rupees.
 * Store pages hide ".00" on whole-rupee amounts ("₹4,850"); pass
 * `{ exact: true }` for CRM tables and invoices ("₹4,850.00").
 */
export function formatMoney(paise: number, options: { exact?: boolean } = {}): string {
  if (!Number.isSafeInteger(paise)) throw new RangeError("Money must be whole paise");
  const rupees = paise / 100;
  if (options.exact || paise % 100 !== 0) return inrExact.format(rupees);
  return inrWhole.format(rupees);
}

/** Percentage saved against the MRP, rounded down so we never over-promise. */
export function percentOff(pricePaise: number, mrpPaise: number): number {
  if (mrpPaise <= pricePaise || mrpPaise <= 0) return 0;
  return Math.floor(((mrpPaise - pricePaise) / mrpPaise) * 100);
}

/** "+919998320254" → "+91 99983 20254" */
export function formatPhone(e164: string): string {
  const m = /^\+91(\d{5})(\d{5})$/.exec(e164);
  return m ? `+91 ${m[1]} ${m[2]}` : e164;
}
