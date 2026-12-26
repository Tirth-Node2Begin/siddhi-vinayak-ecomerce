import { z } from "zod";

export const MAX_LINE_QUANTITY = 9999;
export const MAX_CART_LINES = 100;

export const cartItemSchema = z.object({
  variantId: z
    .string()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, "Unknown item"),
  quantity: z
    .number()
    .int("Enter a whole number")
    .min(1, "Quantity must be at least 1")
    .max(MAX_LINE_QUANTITY, `You can order up to ${MAX_LINE_QUANTITY.toLocaleString("en-IN")} at a time`),
});

/** POST /api/v1/store/cart/preview — a guest cart holds only these two fields. */
export const cartPreviewSchema = z.object({
  items: z.array(cartItemSchema).max(MAX_CART_LINES, `A cart can hold up to ${MAX_CART_LINES} different items`),
});

export type CartItemInput = z.infer<typeof cartItemSchema>;
