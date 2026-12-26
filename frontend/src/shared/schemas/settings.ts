import { z } from "zod";
import { email, gstin, mobile, pan, pincode, requiredText, stateCode } from "./common";

const paise = z.int("Enter an amount.").min(0, "Enter 0 or more.");
const basisPoints = z.int().min(0).max(4000, "GST can't be above 40%.");
const pincodePrefixes = z.array(z.string().regex(/^[1-9][0-9]{0,5}$/, "Enter the first digits of a pincode."));
const reasons = z.array(requiredText(300)).min(1, "Add at least one reason.");

// One schema per row of the `settings` table (database.md §6).
export const settingsSchemas = {
  company: z.object({
    legalName: requiredText(160),
    gstin: gstin.nullable(),
    pan: pan.nullable(),
    stateCode,
    address: z.object({
      line1: requiredText(160),
      line2: z.string().trim().max(160).nullable(),
      city: requiredText(80),
      pincode,
    }),
    phone: mobile,
    whatsapp: mobile,
    email,
    bank: z
      .object({
        name: requiredText(120),
        accountNumber: z
          .string()
          .trim()
          .regex(/^[0-9]{6,18}$/, "Enter the account number, digits only."),
        ifsc: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, "Enter an IFSC like SBIN0001234."),
        branch: requiredText(120),
      })
      .nullable(),
    logoUploadId: z.uuid().nullable(),
  }),
  invoice: z.object({
    // the whole number must fit in 16 characters: SV/26-27/00001
    prefix: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9]{1,4}$/, "Use 1 to 4 letters or digits."),
    footerNote: z.string().trim().max(500),
    terms: z.string().trim().max(2000),
  }),
  pricing: z.object({
    customerDisplay: z.enum(["INCL_GST", "PLUS_GST"]),
    retailerDisplay: z.enum(["INCL_GST", "PLUS_GST"]),
    allowedGstRatesBp: z.array(basisPoints).min(1, "Add at least one GST rate."),
  }),
  delivery: z.object({
    flatChargePaise: paise,
    freeAboveTaxablePaise: paise,
    gstRateBp: basisPoints,
    serviceablePincodePrefixes: pincodePrefixes, // empty = all India
  }),
  payments: z.object({
    onlineEnabled: z.boolean(),
    codEnabled: z.boolean(),
    codPincodePrefixes: pincodePrefixes,
    paymentWindowMinutes: z.int().min(10, "Use at least 10 minutes.").max(1440),
  }),
  orders: z.object({
    buyerCanCancelUntil: z.enum(["PLACED", "CONFIRMED"]),
    buyerCancelReasons: reasons,
    staffCancelReasons: reasons,
    roundTotalToRupee: z.boolean(),
  }),
  retailers: z.object({ rejectReasons: reasons }),
  notifications: z.object({
    smsEnabled: z.boolean(),
    whatsappEnabled: z.boolean(),
    staffAlertEmails: z.array(email),
  }),
};

export type SettingsKey = keyof typeof settingsSchemas;
export type Settings = { [K in SettingsKey]: z.output<(typeof settingsSchemas)[K]> };
