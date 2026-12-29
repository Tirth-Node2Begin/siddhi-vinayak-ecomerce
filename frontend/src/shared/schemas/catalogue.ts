import { z } from "zod";
import { catalogueName, catalogueSlug, sortOrder } from "./common";

/** The lengths of the columns in MySQL (database.md) */
export const CATALOGUE_SLUG_MAX = 100;

const picture = z.object({ uploadId: z.string(), url: z.string() }).nullable();

export const categorySchema = z.object({
  name: catalogueName,
  slug: catalogueSlug,
  /** "" for the top level */
  parentId: z.string(),
  description: z.string().trim().max(500, "Use at most 500 characters."),
  image: picture,
  sortOrder,
});
export type CategoryForm = z.input<typeof categorySchema>;
export type CategoryValues = z.output<typeof categorySchema>;

export const brandSchema = z.object({ name: catalogueName, slug: catalogueSlug, logo: picture });
export type BrandForm = z.input<typeof brandSchema>;
export type BrandValues = z.output<typeof brandSchema>;
