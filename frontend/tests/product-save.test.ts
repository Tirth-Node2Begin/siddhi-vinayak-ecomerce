import { beforeEach, expect, test, vi } from "vitest";
import { publishChecks } from "@/app/crm/(app)/products/editor/form";
import {
  baselineOf,
  NOTHING_SAVED,
  SaveError,
  saveProduct,
  type Baseline,
} from "@/app/crm/(app)/products/editor/save-product";
import { parseRupees, writeRupees } from "@/components/ui/money-input";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { slugify } from "@/lib/slugify";
import { uuid } from "@/lib/uuid";
import { productPricesSchema, productSchema, type ProductForm } from "@/shared/schemas/product";
import { savedProduct, streetLight } from "./product-example";

vi.mock("@/lib/crm-api");

const calls: string[] = [];
const all = { canEdit: true, canPrice: true };

/** Every write works, and says in `calls` that it was made. */
function answer() {
  let ids = 0;
  const reply = (name: string, make: (...sent: never[]) => string) =>
    ((...sent: never[]) => {
      calls.push(name);
      const body = sent.find((part) => typeof part === "object") as { version?: number } | undefined;
      return Promise.resolve({ id: make(...sent), version: (body?.version ?? 0) + 1 });
    }) as never;
  vi.mocked(api.createProduct).mockImplementation(reply("create", () => "p1"));
  vi.mocked(api.updateProduct).mockImplementation(reply("update", (id: never) => id));
  vi.mocked(api.createVariant).mockImplementation(reply("variant+", () => `v${++ids}`));
  vi.mocked(api.updateVariant).mockImplementation(reply("variant", (id: never) => id));
  vi.mocked(api.updateVariantPrices).mockImplementation(reply("prices", (id: never) => id));
  vi.mocked(api.saveProductImages).mockImplementation(reply("images", (id: never) => id));
  vi.mocked(api.saveProductSpecs).mockImplementation(reply("specs", (id: never) => id));
  vi.mocked(api.setProductState).mockImplementation(reply("publish", (id: never) => id));
}

beforeEach(() => {
  vi.resetAllMocks();
  calls.length = 0;
  answer();
});

/** Saves and gives back how far it came, also when it fails. */
async function attempt(start: Baseline, form: ProductForm, options: Partial<typeof all & { publish: boolean }> = {}) {
  let base = start;
  let error: SaveError | undefined;
  await saveProduct(start, form, { ...all, ...options, onSaved: (next) => (base = next) }).catch((reason) => {
    error = reason;
  });
  return { base, error };
}

const messages = (form: unknown, schema = productSchema) =>
  Object.fromEntries(
    (schema.safeParse(form).error?.issues ?? []).map(({ path, message }) => [path.join("."), message]),
  );

const withRow = (index: number, change: Partial<ProductForm["variants"][number]>): ProductForm => {
  const form = streetLight();
  return { ...form, variants: form.variants.map((row, at) => (at === index ? { ...row, ...change } : row)) };
};

test("the example is valid, and comes out as it went in", () => {
  expect(productSchema.parse(streetLight())).toEqual(streetLight());
  expect(productSchema.parse(withRow(0, { sku: " tsl-70-57 " })).variants[0].sku).toBe("TSL-70-57");
});

test("prices: both, or neither; retailer ≤ customer ≤ MRP", () => {
  const prices = (
    customerPricePaise: number | null,
    retailerPricePaise: number | null,
    mrpPaise: number | null = null,
  ) => Object.keys(messages(withRow(0, { customerPricePaise, retailerPricePaise, mrpPaise })));
  expect(prices(null, null)).toEqual([]);
  expect(prices(100000, 90000)).toEqual([]);
  expect(prices(100000, 100001)).toEqual(["variants.0.retailerPricePaise"]);
  expect(prices(100000, null)).toEqual(["variants.0.retailerPricePaise"]);
  expect(prices(100000, 90000, 99999)).toEqual(["variants.0.mrpPaise"]);
  expect(prices(NaN, 90000)).toEqual(["variants.0.customerPricePaise"]);
});

test("a SKU, an option and a specification can't be there twice", () => {
  expect(Object.keys(messages(withRow(1, { sku: "tsl-70-57" })))).toEqual(["variants.1.sku"]);
  const options = [
    { name: "Wattage", value: "70 W" },
    { name: "wattage", value: "100 W" },
  ];
  expect(Object.keys(messages(withRow(0, { options })))).toEqual(["variants.0.options.1.name"]);
  expect(Object.keys(messages({ ...streetLight(), specs: options }))).toEqual(["specs.1.name"]);
});

test("HSN and GST rate", () => {
  for (const hsnCode of ["9405", "940542", "94054200"]) expect(messages({ ...streetLight(), hsnCode })).toEqual({});
  for (const hsnCode of ["", "94054", "94O5"]) {
    expect(Object.keys(messages({ ...streetLight(), hsnCode }))).toEqual(["hsnCode"]);
  }
  expect(messages({ ...streetLight(), gstRateBp: null })).toEqual({ gstRateBp: "Choose the GST rate." });
  expect(messages({ ...streetLight(), gstRateBp: 0 })).toEqual({});
});

test("someone who changes only prices isn't stopped by the other fields", () => {
  const form = { ...withRow(0, { retailerPricePaise: 100001 }), hsnCode: "1" };
  expect(Object.keys(messages(form, productPricesSchema))).toEqual(["variants.0.retailerPricePaise"]);
  expect(productPricesSchema.parse({ ...streetLight(), hsnCode: "1" })).toEqual({ ...streetLight(), hsnCode: "1" });
});

test("rupees to paise and back without a fraction", () => {
  for (let paise = 0; paise < 200_000; paise += 7) expect(parseRupees(writeRupees(paise))).toBe(paise);
  expect(parseRupees("1.15")).toBe(115);
  expect(parseRupees("4.35")).toBe(435);
  expect(parseRupees("₹1,180.5")).toBe(118050);
  expect(parseRupees("  ")).toBeNull();
  for (const text of ["12.345", "abc", "-5", ".", "1.2.3", "1e3"]) expect(parseRupees(text)).toBeNaN();
});

test("an address from a name, and a key", () => {
  expect(slugify("  Test LED Street-Light (70 W) ", 220)).toBe("test-led-street-light-70-w");
  expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});

test("what the website needs", () => {
  const missing = (form: ProductForm) => publishChecks(form).filter(({ done }) => !done);
  expect(missing(streetLight())).toEqual([]);
  expect(missing({ ...streetLight(), photos: [], variants: [] }).map(({ key }) => key)).toEqual(["photo", "variants"]);
  const unpriced = { customerPricePaise: null, retailerPricePaise: null };
  expect(missing(withRow(1, unpriced)).map(({ key }) => key)).toEqual(["prices:TSL-100-40"]);
  expect(missing(withRow(1, { ...unpriced, isActive: false }))).toEqual([]);
  // a product for a quote needs no price, but a buyer must read what it is
  const quote: ProductForm = { ...withRow(1, unpriced), sellingMode: "REQUEST_QUOTE" };
  expect(missing(quote).map(({ key }) => key)).toEqual(["scope"]);
  expect(missing({ ...quote, description: "Built to your drawing." })).toEqual([]);
});

test("a new product: draft, variants, photos with the new IDs, specifications, then the website", async () => {
  const { base } = await attempt(NOTHING_SAVED, streetLight(), { publish: true });
  expect(calls).toEqual(["create", "variant+", "variant+", "images", "specs", "publish"]);
  expect(vi.mocked(api.saveProductImages).mock.calls[0]).toEqual([
    "p1",
    { version: 1, images: [{ uploadId: "u1", alt: null, variantId: "v2" }] },
  ]);
  expect(vi.mocked(api.setProductState).mock.calls[0]).toEqual(["p1", "publish", 3]);
  expect(base.form).toEqual(streetLight());

  // nothing changed since
  calls.length = 0;
  await attempt(base, streetLight());
  expect(calls).toEqual([]);
});

test("without the right to change prices none are sent", async () => {
  await attempt(NOTHING_SAVED, withRow(0, {}), { canPrice: false });
  expect(vi.mocked(api.createVariant).mock.calls[0][1]).not.toHaveProperty("customerPricePaise");
  expect(calls).not.toContain("prices");
});

test("a retry sends only the rest and creates nothing twice", async () => {
  vi.mocked(api.createVariant).mockImplementationOnce(async () => ({ id: "v1", version: 1 }));
  vi.mocked(api.createVariant).mockImplementationOnce(async () => {
    throw new ApiError(409, { code: "CONFLICT", fields: { sku: "This SKU is already used." } });
  });
  const first = await attempt(NOTHING_SAVED, streetLight());
  expect(first.error?.done).toEqual(["the product details", "TSL-70-57"]);
  expect(first.error?.fieldInForm("sku")).toBe("variants.1.sku");
  expect(first.base.form.variants.map(({ sku }) => sku)).toEqual(["TSL-70-57"]);

  calls.length = 0;
  answer();
  const second = await attempt(first.base, withRow(1, { sku: "TSL-100-41" }));
  expect(calls).toEqual(["variant+", "images", "specs"]);
  expect(second.error).toBeUndefined();
  expect(second.base.id).toBe("p1");
});

const lost = async () => {
  throw new ApiError(0, { code: "NETWORK" });
};

test("a creation whose answer got lost is never made twice, whatever is typed before the retry", async () => {
  vi.mocked(api.createProduct).mockImplementationOnce(lost).mockImplementationOnce(lost);
  const first = await attempt(NOTHING_SAVED, streetLight());
  const second = await attempt(first.base, streetLight());
  vi.mocked(api.createVariant).mockImplementationOnce(lost);
  const third = await attempt(second.base, { ...streetLight(), name: "Another name" });
  const creations = vi.mocked(api.createProduct).mock.calls;
  expect(new Set(creations.map(([, key]) => key)).size).toBe(1);
  expect(new Set(creations.map(([body]) => JSON.stringify(body))).size).toBe(1);
  // what was typed since is a change of that product
  expect(vi.mocked(api.updateProduct).mock.calls).toEqual([["p1", { version: 1, name: "Another name" }]]);

  // the same for a variant
  calls.length = 0;
  const { base, error } = await attempt(third.base, { ...withRow(0, { sku: "TSL-71" }), name: "Another name" });
  expect(error).toBeUndefined();
  const [[, sent, key], [, again, sameKey]] = vi.mocked(api.createVariant).mock.calls;
  expect([again, sameKey]).toEqual([sent, key]);
  expect(calls).toEqual(["variant+", "variant+", "variant", "images", "specs"]);
  expect(base.form.variants[0].sku).toBe("TSL-71");
});

test("a creation that was refused isn't tried again as it was", async () => {
  vi.mocked(api.createProduct).mockRejectedValueOnce(new ApiError(409, { code: "CONFLICT" }));
  const { base } = await attempt(NOTHING_SAVED, streetLight());
  await attempt(base, { ...streetLight(), slug: "other" });
  const [[, first], [body, second]] = vi.mocked(api.createProduct).mock.calls;
  expect(second).not.toBe(first);
  expect(body.slug).toBe("other");
  expect(calls.filter((call) => call === "create")).toHaveLength(1);
});

test("a change whose answer got lost is recognised; one of somebody else is not", async () => {
  const server = savedProduct();
  const start = baselineOf(server);
  const [row, ...others] = start.form.variants;
  const form = {
    ...start.form,
    name: "New name",
    variants: [{ ...row, customerPricePaise: 110000 }, ...others],
  };
  vi.mocked(api.updateProduct).mockImplementationOnce(lost);
  const first = await attempt(start, form);
  vi.mocked(api.getProduct).mockResolvedValueOnce({ ...server, name: "New name", version: server.version + 1 });
  vi.mocked(api.updateVariantPrices).mockImplementationOnce(lost);
  const second = await attempt(first.base, form);
  expect(calls).toEqual([]); // the name was there already, the prices got no answer
  expect(second.base.version).toBe(server.version + 1);

  const [variant, ...rest] = server.variants;
  vi.mocked(api.getProduct).mockResolvedValueOnce({
    ...server,
    variants: [{ ...variant, customerPricePaise: 110000, version: variant.version + 1 }, ...rest],
  });
  const third = await attempt(second.base, form);
  expect(third.error).toBeUndefined();
  expect(calls).toEqual([]);

  // it never arrived, and somebody else changed the product: sent with the old version, so the server refuses it
  vi.mocked(api.getProduct).mockResolvedValueOnce({ ...server, name: "Theirs", version: server.version + 1 });
  await attempt(first.base, { ...form, variants: start.form.variants });
  expect(vi.mocked(api.updateProduct).mock.lastCall![1]).toEqual({ version: server.version, name: "New name" });
});

test("a publish whose answer got lost isn't sent again", async () => {
  const server = savedProduct();
  const start = baselineOf(server);
  vi.mocked(api.setProductState).mockImplementationOnce(lost);
  const first = await attempt(start, start.form, { publish: true });
  vi.mocked(api.getProduct).mockResolvedValueOnce({ ...server, state: "published", version: server.version + 1 });
  const second = await attempt(first.base, start.form, { publish: true });
  expect(second.error).toBeUndefined();
  expect(second.base.version).toBe(server.version + 1);
  expect(api.setProductState).toHaveBeenCalledTimes(1);
});

test("a variant that goes on is saved before one that goes off, wherever it stands", async () => {
  const server = savedProduct();
  server.variants[1] = { ...server.variants[1], isActive: false };
  const start = baselineOf(server);
  const [first, second] = start.form.variants;
  await attempt(start, {
    ...start.form,
    variants: [
      { ...first, isActive: false },
      { ...second, isActive: true },
    ],
  });
  expect(vi.mocked(api.updateVariant).mock.calls.map(([id]) => id)).toEqual([second.key, first.key]);
});

test("only what changed is sent, with the version that was loaded", async () => {
  const start = baselineOf(savedProduct());
  await attempt(start, { ...start.form, name: "New name" });
  expect(calls).toEqual(["update"]);
  expect(vi.mocked(api.updateProduct).mock.calls[0]).toEqual([savedProduct().id, { version: 4, name: "New name" }]);
});

test("a variant that goes on gets its prices first; one that goes off loses them last", async () => {
  const product = savedProduct();
  product.variants[1] = { ...product.variants[1], isActive: false, customerPricePaise: null, retailerPricePaise: null };
  const start = baselineOf(product);
  const on = { ...start.form.variants[1], isActive: true, customerPricePaise: 150000, retailerPricePaise: 135000 };
  await attempt(start, { ...start.form, variants: [start.form.variants[0], on] });
  expect(calls).toEqual(["prices", "variant"]);
  expect(vi.mocked(api.updateVariant).mock.calls[0][1].version).toBe(3); // the one that the prices gave back

  calls.length = 0;
  const off = {
    ...start.form.variants[0],
    isActive: false,
    mrpPaise: null,
    customerPricePaise: null,
    retailerPricePaise: null,
  };
  await attempt(start, { ...start.form, variants: [off, start.form.variants[1]] });
  expect(calls).toEqual(["variant", "prices"]);
});

test("someone who changes only prices sends only prices", async () => {
  const start = baselineOf(savedProduct());
  const [first, second] = start.form.variants;
  await attempt(
    start,
    { ...start.form, name: "x", variants: [{ ...first, customerPricePaise: 110000 }, second] },
    { canEdit: false },
  );
  expect(calls).toEqual(["prices"]);
});

test("a refused photo and a failed publish leave the rest saved", async () => {
  vi.mocked(api.saveProductImages).mockRejectedValueOnce(
    new ApiError(422, { fields: { "images.0.uploadId": "Upload it again.", "images.0.variantId": "Choose one." } }),
  );
  const { error, base } = await attempt(NOTHING_SAVED, streetLight(), { publish: true });
  expect(Object.keys((error?.reason as ApiError).fields!).map(error!.fieldInForm)).toEqual([
    "photos.0.alt",
    "photos.0.variant",
  ]);
  expect(calls).not.toContain("publish");

  calls.length = 0;
  await attempt(base, streetLight(), { publish: true });
  expect(calls).toEqual(["images", "specs", "publish"]);
});
