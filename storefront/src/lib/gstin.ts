const CHARS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Format and check digit of a GST number. It doesn't prove the number is registered. */
export function validGstin(gstin: string) {
  if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(gstin)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    const n = CHARS.indexOf(gstin[i]!) * (i % 2 ? 2 : 1);
    sum += Math.floor(n / 36) + (n % 36);
  }
  return CHARS[(36 - (sum % 36)) % 36] === gstin[14];
}
