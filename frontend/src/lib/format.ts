// How the CRM writes numbers, dates and phone numbers: docs/crm-style.md §11. Every time is IST.
const TIME_ZONE = "Asia/Kolkata";

const rupees = (options?: Intl.NumberFormatOptions) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", signDisplay: "negative", ...options });

const exact = rupees();
const whole = rupees({ maximumFractionDigits: 0 });
const short = rupees({ minimumFractionDigits: 0, maximumFractionDigits: 1 });
const count = new Intl.NumberFormat("en-IN");

/** Tables and details: 12345650 → "₹1,23,456.50" */
export const formatMoney = (paise: number) => exact.format(paise / 100);

/** Cards: 48230000 → "₹4,82,300" */
export const formatRupees = (paise: number) => whole.format(paise / 100);

const SHORT_UNITS = [
  [1e7, "Cr"],
  [1e5, "L"],
  [1e3, "K"],
] as const;

/** Chart axes: 12000000 → "₹1.2L". Not Intl's own short form, because many browsers write 50 thousand as "50T". */
export function formatMoneyShort(paise: number) {
  const value = paise / 100;
  // 0.9995: an amount that rounds up to the next unit is written in it, so 99,960 is ₹1L and not ₹100K
  const unit = SHORT_UNITS.find(([size]) => Math.abs(value) >= size * 0.9995);
  return unit ? short.format(value / unit[0]) + unit[1] : whole.format(value);
}

const UNITS = { PIECE: "piece", METRE: "metre", COIL: "coil", SET: "set" };

export type Unit = keyof typeof UNITS;

/** 12, "COIL" → "12 coils" */
export const formatQuantity = (quantity: number, unit: Unit) =>
  `${count.format(quantity)} ${UNITS[unit]}${Math.abs(quantity) === 1 ? "" : "s"}`;

/** "+919998320254" → "+91 99983 20254" */
export const formatPhone = (phone: string) => phone.replace(/^(\+91)(\d{5})(\d{5})$/, "$1 $2 $3");

const DAY = { timeZone: TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric" } as const;
const tableDate = new Intl.DateTimeFormat("en-IN", DAY);
const tableDateTime = new Intl.DateTimeFormat("en-IN", {
  ...DAY,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const sentenceDate = new Intl.DateTimeFormat("en-IN", { timeZone: TIME_ZONE, dateStyle: "medium" });
const sentenceDateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: TIME_ZONE,
  dateStyle: "medium",
  timeStyle: "short",
});

/** Tables: "24-12-2026" */
export const formatDate = (iso: string) => tableDate.format(new Date(iso)).replaceAll("/", "-");

/** Tables: "24-12-2026 15:42" */
export const formatDateTime = (iso: string) =>
  tableDateTime.format(new Date(iso)).replaceAll("/", "-").replace(",", "");

/** Sentences: "24 Dec 2026, 3:42 pm", or "24 Dec 2026" for a date without a time ("2026-12-24"). */
export const formatDateInSentence = (iso: string) =>
  (iso.length === 10 ? sentenceDate : sentenceDateTime).format(new Date(iso));

const fullDate = new Intl.DateTimeFormat("en-IN", { timeZone: TIME_ZONE, dateStyle: "full" });

/** "Saturday, 26 December 2026" */
export const formatFullDate = (date: Date) => fullDate.format(date);

/** For a date field, which writes 05/01 or 01/05 as the browser likes. Undefined while it is empty. */
export const dateHint = (date: string | null) => (date ? formatFullDate(new Date(date)) : undefined);

const ago = new Intl.RelativeTimeFormat("en-IN", { style: "short", numeric: "auto" });
const MINUTE = 60_000;

// India has no summer time, so the offset is always the same
const istDay = (time: number) => Math.floor((time + 330 * MINUTE) / (1440 * MINUTE));

/** Days since then on the IST calendar: 0 is today, 1 is yesterday. */
export const daysAgo = (iso: string, now = Date.now()) => Math.max(0, istDay(now) - istDay(Date.parse(iso)));

/** For lamp sentences: "today" · "yesterday" · "3 days ago" */
export const formatDaysAgo = (iso: string, now?: number) => ago.format(-daysAgo(iso, now), "day");

/** Dashboard and activity: "just now" · "5 min ago" · "2 hr ago" · "yesterday" · "3 days ago" */
export function formatAgo(iso: string, now = Date.now()) {
  const minutes = Math.floor((now - Date.parse(iso)) / MINUTE);
  if (minutes < 1) return "just now"; // also when this computer's clock is behind the server's
  if (minutes < 60) return ago.format(-minutes, "minute");
  if (daysAgo(iso, now) === 0) return ago.format(-Math.floor(minutes / 60), "hour");
  return formatDaysAgo(iso, now);
}
