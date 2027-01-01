import { z } from "zod";
import { priceErrors } from "../pricing";
import { hsn, requiredText, sku, slug } from "./common";

/** Stays "" in the form when it is empty; saveProduct sends null. */
const optionalText = (max: number) => z.string().trim().max(max, `Use at most ${max} characters.`);

const chosen = (message: string) => z.string().min(1, message);

/** Paise without GST, null while it is empty, NaN while the text is not an amount (MoneyInput) */
const price = z.number("Enter an amount like 1180 or 1180.50.").nullable();

type Pair = { name: string; value: string };

/** Marks a name that was already used higher up, whatever its capitals. */
function noTwice(key: "name" | "sku", message: string) {
  return (rows: Partial<Record<typeof key, string>>[], context: z.RefinementCtx) => {
    const seen = new Set<string>();
    rows.forEach((row, index) => {
      const name = row[key]?.toLowerCase();
      if (name && seen.has(name)) context.addIssue({ code: "custom", path: [index, key], message });
      if (name) seen.add(name);
    });
  };
}

const pairs = (max: number, nameMax: number, valueMax: number) =>
  z
    .array(z.object({ name: requiredText(nameMax), value: requiredText(valueMax) }) satisfies z.ZodType<Pair>)
    .max(max, `Use at most ${max} rows.`)
    .superRefine(noTwice("name", "This name is already in the list."));

const prices = { mrpPaise: price, customerPricePaise: price, retailerPricePaise: price };

function checkPrices(row: z.output<z.ZodObject<typeof prices>>, context: z.RefinementCtx) {
  // only these three: priceErrors looks at everything it gets
  const { mrpPaise, customerPricePaise, retailerPricePaise } = row;
  for (const [field, message] of Object.entries(priceErrors({ mrpPaise, customerPricePaise, retailerPricePaise }))) {
    context.addIssue({ code: "custom", path: [field], message });
  }
}

const variant = z
  .object({
    /** The ID of a saved variant; made up here for one that isn't saved yet */
    key: z.string(),
    sku,
    label: requiredText(120),
    options: pairs(10, 40, 80),
    lowStockLevel: z
      .string()
      .trim()
      .regex(/^\d{1,7}$/, "Enter a whole number, 0 or more.")
      .refine((text) => Number(text) <= 1_000_000, "Enter 10,00,000 or less."),
    sortOrder: z.number(),
    isActive: z.boolean(),
    ...prices,
  })
  .superRefine(checkPrices);

/** The whole product as the editor holds it. What goes in and what comes out has the same shape. */
export const productSchema = z.object({
  name: requiredText(200),
  slug,
  categoryId: chosen("Choose a category."),
  modelNumber: optionalText(80),
  shortDescription: optionalText(300),
  description: optionalText(10_000),
  unit: z.enum(["PIECE", "METRE", "COIL", "SET"]),
  /** A choice of its own: a missing price never makes a product one for a quote */
  sellingMode: z.enum(["BUY_ONLINE", "REQUEST_QUOTE"]),
  leadTime: optionalText(80),
  datasheet: z.object({ uploadId: z.string(), url: z.string(), name: z.string() }).nullable(),
  photos: z
    .array(
      z.object({
        uploadId: z.string(),
        url: z.string(),
        alt: optionalText(200),
        /** The `key` of a variant, or "" */
        variant: z.string(),
      }),
    )
    .max(20, "A product can have 20 photos."),
  specs: pairs(50, 80, 200),
  variants: z.array(variant).superRefine(noTwice("sku", "Another variant above has this SKU.")),
  hsnCode: hsn,
  gstRateBp: z
    .number()
    .nullable()
    .refine((rate) => rate !== null, "Choose the GST rate."),
});

export type ProductForm = z.input<typeof productSchema>;
export type VariantRow = ProductForm["variants"][number];

/** For someone who may only change prices: a mistake in a field they can't reach must not stop them. */
export const productPricesSchema = z.looseObject({
  variants: z.array(z.looseObject(prices).superRefine(checkPrices)),
}) as unknown as typeof productSchema;
