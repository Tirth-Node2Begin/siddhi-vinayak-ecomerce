import { z } from "zod";
import { STATES, type StateCode } from "../constants";
import { isValidGstin } from "../gst";

// Field rules used by the forms and the API (frontend.md §10).
const trimmed = z.string("Fill in this field.").trim();

export const requiredText = (max: number) =>
  trimmed.min(1, "Fill in this field.").max(max, `Use at most ${max} characters.`);

export const email = trimmed.toLowerCase().max(254).pipe(z.email("Enter a valid email address."));

/** Accepts 99983 20254, 099983 20254 or +91 99983 20254. Stored as +919998320254. */
export const mobile = trimmed
  .transform((value) => value.replace(/[\s-]/g, "").replace(/^(\+91|0)/, ""))
  .pipe(z.string().regex(/^[6-9][0-9]{9}$/, "Enter a 10-digit mobile number."))
  .transform((digits) => `+91${digits}`);

/** Accepts 390 001 too. */
export const pincode = trimmed
  .transform((value) => value.replace(/\s/g, ""))
  .pipe(z.string().regex(/^[1-9][0-9]{5}$/, "Enter a 6-digit pincode."));

export const stateCode = z.custom<StateCode>(
  (value) => typeof value === "string" && Object.hasOwn(STATES, value),
  "Choose a state.",
);

export const gstin = trimmed
  .toUpperCase()
  .length(15, "GSTIN must be 15 characters.")
  .refine(isValidGstin, "This GSTIN is not valid. Check it against the GST certificate.");

export const pan = trimmed.toUpperCase().regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, "Enter a PAN like ABCDE1234F.");

export const sku = trimmed
  .toUpperCase()
  .min(1, "Fill in this field.")
  .regex(/^[A-Z0-9][A-Z0-9._/-]{0,39}$/, "Use up to 40 letters, digits and - . _ / without spaces.");

const slugOf = (max: number) =>
  requiredText(max).regex(
    /^[a-z0-9]+(-[a-z0-9]+)*$/,
    "Use small letters, digits and single hyphens, like led-street-light.",
  );

/** The last part of a product's address: /product/led-street-light/ */
export const slug = slugOf(220);

/** Categories and brands */
export const catalogueName = requiredText(80);
export const catalogueSlug = slugOf(100);

/** A day without a time, as a date field gives it: "2026-12-24" */
export const date = trimmed
  .min(1, "Fill in this field.")
  .regex(/^[12]\d{3}-\d\d-\d\d$/, "Enter a date.")
  .pipe(z.iso.date("Enter a date."));

/** Typed as text, sent as a number */
export const sortOrder = trimmed
  .min(1, "Fill in this field.")
  .regex(/^\d{1,4}$/, "Enter a whole number from 0 to 9999.")
  .transform(Number);

export const hsn = trimmed.regex(/^[0-9]{4}([0-9]{2}){0,2}$/, "Enter an HSN code of 4, 6 or 8 digits.");
