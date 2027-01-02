import { z } from "zod";
import { parseRupees } from "@/components/ui/money-input";
import { MAX_PRICE_PAISE } from "../pricing";
import { email, gstin, mobile, pan, pincode, requiredText, stateCode } from "./common";

// One schema per section of Settings, each a row of the `settings` table (database.md §6): from what the form holds
// to what the API saves.
// The rules are those of SettingRules.php.

/** A field that may stay empty. Empty is stored as null. */
const optional = <Output>(rule: z.ZodType<Output, string>) =>
  z
    .string()
    .transform((text) => text.trim() || null)
    .pipe(rule.nullable());

const code = (pattern: RegExp, message: string) => requiredText(40).toUpperCase().regex(pattern, message);

export const ifsc = code(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Enter an IFSC like SBIN0001234.");
export const accountNumber = code(/^[0-9]{6,18}$/, "Enter the account number, digits only.");
/** Short, so the whole number fits in the 16 characters that GST allows: SV/26-27/00001 */
export const invoicePrefix = code(/^[A-Z0-9]{1,4}$/, "Use 1 to 4 letters or digits.");
export const pincodePrefix = code(/^[1-9][0-9]{0,5}$/, "Enter the first digits of a pincode.");

/** Typed in rupees, saved in paise */
const rupees = z
  .string()
  .refine((text) => text.trim() !== "", { error: "Fill in this field.", abort: true })
  .transform((text) => parseRupees(text) ?? NaN)
  .pipe(z.number("Enter an amount like 1180 or 1180.50.").max(MAX_PRICE_PAISE, "Enter ₹21,00,000 or less."));

/** Typed in percent, saved in basis points */
export const percent = requiredText(10)
  .regex(/^\d{1,3}(\.\d{1,2})?$/, "Enter a percentage like 18 or 2.5.")
  .transform((text) => Math.round(Number(text) * 100))
  .pipe(z.number().max(4000, "GST can't be above 40%."));

/** Several short values in one field, with commas, spaces or lines between them. */
const listOf = <Output extends string | number>(rule: z.ZodType<Output, string>, max: number, none?: string) =>
  z.string().transform((text, context) => {
    const stop = (message: string) => {
      context.addIssue({ code: "custom", message });
      return z.NEVER;
    };
    const parts = text.split(/[\s,;]+/).filter(Boolean);
    if (none && parts.length === 0) return stop(none);
    if (parts.length > max) return stop(`Add at most ${max}.`);
    const values: Output[] = [];
    for (const part of parts) {
      const result = rule.safeParse(part);
      if (!result.success) return stop(`${part}: ${result.error.issues[0].message}`);
      if (values.includes(result.data)) return stop(`${part} is in the list twice.`);
      values.push(result.data);
    }
    return values;
  });

const pincodePrefixes = listOf(pincodePrefix, 200);

/** Rows of the form, because React Hook Form can't move plain texts */
const reasons = z
  .array(z.object({ text: requiredText(300) }))
  .min(1, "Add at least one reason.")
  .max(30, "Add at most 30.")
  .superRefine((rows, context) => {
    const seen = new Set<string>();
    rows.forEach(({ text }, index) => {
      const same = text.toLowerCase();
      if (seen.has(same)) {
        context.addIssue({ code: "custom", path: [index, "text"], message: "This is already in the list." });
      }
      seen.add(same);
    });
  })
  .transform((rows) => rows.map(({ text }) => text));

const lines = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`);
const display = z.enum(["INCL_GST", "PLUS_GST"]);

const bankDetails = z.object({ name: requiredText(120), accountNumber, ifsc, branch: requiredText(120) });

/** All four, or none of them */
const bank = z
  .object({ name: z.string(), accountNumber: z.string(), ifsc: z.string(), branch: z.string() })
  .transform((typed, context) => {
    if (Object.values(typed).every((text) => text.trim() === "")) return null;
    const result = bankDetails.safeParse(typed);
    if (result.success) return result.data;
    for (const { path, message } of result.error.issues) context.addIssue({ code: "custom", path, message });
    return z.NEVER;
  });

export const settingsSchemas = {
  company: z
    .object({
      legalName: requiredText(160),
      gstin: optional(gstin),
      pan: optional(pan),
      stateCode: stateCode as z.ZodType<z.output<typeof stateCode>, string>,
      address: z.object({
        line1: requiredText(160),
        line2: optional(requiredText(160)),
        city: requiredText(80),
        pincode,
      }),
      phone: mobile,
      whatsapp: mobile,
      email,
      bank,
      logo: z.object({ uploadId: z.string(), url: z.string() }).nullable(),
    })
    .superRefine((company, context) => {
      if (!company.gstin) return;
      if (company.pan && company.pan !== company.gstin.slice(2, 12)) {
        context.addIssue({ code: "custom", path: ["pan"], message: "This PAN does not match the GSTIN." });
      }
      if (company.stateCode !== company.gstin.slice(0, 2)) {
        context.addIssue({ code: "custom", path: ["stateCode"], message: "The GSTIN belongs to another state." });
      }
    })
    .transform(({ logo, ...company }) => ({ ...company, logoUploadId: logo?.uploadId ?? null })),
  invoice: z.object({ prefix: invoicePrefix, footerNote: lines(500), terms: lines(2000) }),
  pricing: z.object({
    customerDisplay: display,
    retailerDisplay: display,
    allowedGstRatesBp: listOf(percent, 20, "Add at least one GST rate."),
  }),
  delivery: z.object({
    flatChargePaise: rupees,
    freeAboveTaxablePaise: rupees,
    gstRateBp: percent,
    serviceablePincodePrefixes: pincodePrefixes, // empty = all India
  }),
  payments: z
    .object({
      onlineEnabled: z.boolean(),
      codEnabled: z.boolean(),
      codPincodePrefixes: pincodePrefixes,
      paymentWindowMinutes: requiredText(10)
        .regex(/^\d+$/, "Enter a whole number.")
        .transform(Number)
        .pipe(z.number().min(10, "Use at least 10 minutes.").max(1440, "Use at most 1440 minutes, which is a day.")),
    })
    .refine((payments) => !payments.codEnabled || payments.codPincodePrefixes.length > 0, {
      path: ["codPincodePrefixes"],
      message: "Add at least one pincode area, or switch cash on delivery off.",
    }),
  orders: z.object({
    buyerCanCancelUntil: z.enum(["PLACED", "CONFIRMED"]),
    buyerCancelReasons: reasons,
    staffCancelReasons: reasons,
    roundTotalToRupee: z.boolean(),
  }),
  retailers: z.object({ rejectReasons: reasons }),
  website: z.object({
    heroProduct: z.enum(["NEWEST", "BEST_SELLER_DAY", "BEST_SELLER_WEEK", "BEST_SELLER_MONTH", "BEST_SELLER"]),
  }),
};

export type SettingsKey = keyof typeof settingsSchemas;
export type Settings = { [K in SettingsKey]: z.output<(typeof settingsSchemas)[K]> };
export type SettingsForms = { [K in SettingsKey]: z.input<(typeof settingsSchemas)[K]> };

/** The first invoice of the financial year (April to March) that `day` is in: "2026-12-29" gives SV/26-27/00001 */
export function sampleInvoiceNumber(prefix: string, day: string) {
  const [year, month] = day.split("-").map(Number);
  const start = month < 4 ? year - 1 : year;
  const short = (value: number) => String(value % 100).padStart(2, "0");
  return `${prefix.trim().toUpperCase()}/${short(start)}-${short(start + 1)}/00001`;
}
