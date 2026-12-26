import { z } from "zod";
import type { DeliveryMethod, OrderStatus } from "../constants";
import { requiredText } from "./common";

/** Goods worth more than this need an e-way bill (backend.md §7.6). */
export const EWAY_BILL_ABOVE_PAISE = 5_000_000;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .transform((text) => text || undefined);

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

function delivery(totalPaise: number) {
  const shared = {
    expectedDeliveryDate: z
      .string()
      .min(1, "Choose the date it should arrive.")
      .refine((date) => date === "" || date >= today(), "Choose today or a later date."),
    ewayBillNumber:
      totalPaise > EWAY_BILL_ABOVE_PAISE
        ? z
            .string()
            .transform((text) => text.replace(/\s/g, ""))
            .pipe(z.string().regex(/^\d{12}$/, "Enter the 12 digits of the e-way bill."))
        : z.string().transform(() => null),
  };
  const byCarrier = {
    ...shared,
    carrierName: requiredText(80),
    trackingNumber: requiredText(60),
    vehicleNumber: z.string().transform(() => null),
  };
  return z.discriminatedUnion(
    "method",
    [
      // nothing chosen yet: always refused, but the other fields are checked in the same go
      z.object({
        method: z.literal("" as DeliveryMethod).refine(() => false, "Choose how it is sent."),
        ...shared,
        carrierName: z.string().transform(() => null),
        trackingNumber: z.string().transform(() => null),
        vehicleNumber: z.string().transform(() => null),
      }),
      z.object({ method: z.literal("COURIER"), ...byCarrier }),
      z.object({ method: z.literal("TRANSPORT"), ...byCarrier }),
      z.object({
        method: z.literal("OWN_VEHICLE"),
        ...shared,
        carrierName: z.string().transform(() => null),
        trackingNumber: z.string().transform(() => null),
        vehicleNumber: requiredText(20).transform((text) => text.toUpperCase()),
      }),
    ],
    "Choose how it is sent.",
  );
}

export type OrderStepForm = {
  note: string;
  receiverName: string;
  delivery: {
    method: DeliveryMethod | "";
    carrierName: string;
    trackingNumber: string;
    vehicleNumber: string;
    ewayBillNumber: string;
    expectedDeliveryDate: string;
  };
};

export type OrderStep = {
  note?: string;
  receiverName?: string;
  delivery?: z.output<ReturnType<typeof delivery>>;
};

/** What staff fill in when they move an order. The delivery details count only for the step to Dispatched. */
export const orderStepSchema = (to: OrderStatus, totalPaise: number): z.ZodType<OrderStep, OrderStepForm> =>
  z.object({
    note: optionalText(500),
    receiverName: optionalText(120),
    delivery:
      to === "DISPATCHED" ? delivery(totalPaise) : z.custom<OrderStepForm["delivery"]>().transform(() => undefined),
  });
