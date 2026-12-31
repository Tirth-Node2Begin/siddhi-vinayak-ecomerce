import { z } from "zod";
import { email, gstin, mobile, pincode, requiredText, stateCode } from "./common";

/** A field that may stay empty. Empty is stored as null. */
const optional = <Output>(rule: z.ZodType<Output, string>) =>
  z
    .string()
    .transform((text) => text.trim() || null)
    .pipe(rule.nullable());

export const vendorSchema = z.object({
  name: requiredText(160),
  contactPerson: optional(requiredText(120)),
  mobile: optional(mobile),
  email: optional(email),
  gstin: optional(gstin),
  addressLine1: optional(requiredText(160)),
  city: optional(requiredText(80)),
  stateCode: optional(stateCode as z.ZodType<z.output<typeof stateCode>, string>),
  pincode: optional(pincode),
  notes: optional(requiredText(500)),
});

export type VendorForm = z.input<typeof vendorSchema>;
