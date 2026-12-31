import { z } from "zod";
import { ADJUSTMENT_REASONS, type AdjustmentReason } from "../constants";

const MOST = 1_000_000;
const REASONS = Object.keys(ADJUSTMENT_REASONS) as AdjustmentReason[];

/** -1, +5 or 5, also with the minus sign that some keyboards write */
const change = z
  .string()
  .trim()
  .min(1, "Fill in this field.")
  .transform((text) => text.replace("−", "-"))
  .pipe(z.string().regex(/^[+-]?\d{1,15}$/, "Enter a whole number."))
  .transform(Number)
  .pipe(
    z
      .number()
      .refine((quantity) => quantity !== 0, "Enter a number other than 0.")
      .min(-MOST, `Enter -${MOST} or more.`)
      .max(MOST, `Enter ${MOST} or less.`),
  );

/** `onHand`: what can be taken away at most. The server checks it again. */
export const adjustmentSchema = (onHand: number) =>
  z
    .object({
      quantityChange: change.refine((quantity) => onHand + quantity >= 0, `Only ${onHand} on hand.`),
      reason: z.enum(REASONS, "Choose one from the list.") as z.ZodType<AdjustmentReason, string>,
      note: z
        .string()
        .trim()
        .max(300, "Use at most 300 characters.")
        .transform((text) => text || null),
    })
    .refine(({ reason, note }) => reason !== "OTHER" || note !== null, {
      path: ["note"],
      error: "Write what happened.",
      when: () => true, // together with the mistakes of the other fields
    });
export type AdjustmentForm = z.input<ReturnType<typeof adjustmentSchema>>;
export type AdjustmentValues = z.output<ReturnType<typeof adjustmentSchema>>;
