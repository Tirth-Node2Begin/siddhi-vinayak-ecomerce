import { ApiError } from "@/lib/api-client";
import {
  createProduct,
  createVariant,
  getProduct,
  saveProductImages,
  saveProductSpecs,
  setProductState,
  updateProduct,
  updateVariant,
  updateVariantPrices,
  type ProductDetail,
  type Saved,
} from "@/lib/crm-api";
import { uuid } from "@/lib/uuid";
import type { ProductForm, VariantRow } from "@/shared/schemas/product";
import { EMPTY, productFields, productImages, toForm, variantFields, variantPrices } from "./form";

/** What the server has. A retry compares with this, so it sends only what is still missing. */
export type Baseline = {
  /** null until the draft exists; from then on it is only ever changed, never created again */
  id: string | null;
  version: number;
  form: ProductForm;
  /** The ID and version of each saved variant, by the key of its row */
  variants: Record<string, Saved>;
  /** Each creation that got no clear answer: its Idempotency-Key, what was sent, and the part of the form it came from */
  creating: Record<string, { key: string; body: string; from: ProductForm | VariantRow }>;
  /** A change that got no clear answer, and the form as it is if the server did save it. `row`: the key of a variant */
  unsure?: { form: ProductForm; row?: string; publish?: boolean };
};

export const NOTHING_SAVED: Baseline = { id: null, version: 0, form: EMPTY, variants: {}, creating: {} };

export const baselineOf = (product: ProductDetail): Baseline => ({
  id: product.id,
  version: product.version,
  form: toForm(product),
  variants: Object.fromEntries(product.variants.map(({ id, version }) => [id, { id, version }])),
  creating: {},
});

/** One step failed. What was saved before it stays saved. */
export class SaveError extends Error {
  constructor(
    readonly reason: unknown,
    /** What was saved in this attempt: "the product details", "TSL-70-57" */
    readonly done: string[],
    /** From a field in the request to the same one in the form: "sku" → "variants.1.sku" */
    readonly fieldInForm: (field: string) => string,
  ) {
    super("Saving the product stopped halfway", { cause: reason });
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** No answer, or not one of ours: it may have been saved all the same. */
const isUnclear = (reason: unknown) => !(reason instanceof ApiError) || reason.status === 0 || reason.status >= 500;

/** The server looked at it and saved nothing. */
const isRefused = (reason: unknown) =>
  reason instanceof ApiError && [409, 422].includes(reason.status) && reason.code !== "REQUEST_IN_PROGRESS";

/** What is new in the baseline if the change without an answer did arrive; else the next step meets the real conflict. */
function arrived(base: Baseline, server: ProductDetail): Partial<Baseline> {
  const { form, row, publish } = base.unsure!;
  const found = toForm(server);
  if (row !== undefined) {
    const { id, version } = base.variants[row];
    const now = server.variants.find((variant) => variant.id === id);
    const parts = (rows: VariantRow[], key: string) =>
      rows.filter((entry) => entry.key === key).map((entry) => [variantFields(entry), variantPrices(entry)]);
    if (now?.version !== version + 1 || !same(parts(found.variants, id), parts(form.variants, row))) return {};
    return { form, variants: { ...base.variants, [row]: { id, version: now.version } } };
  }
  const parts = (of: ProductForm, idOf: (key: string) => string) => [
    productFields(of),
    productImages(of.photos, idOf),
    of.specs,
  ];
  const isOurs =
    server.version === base.version + 1 &&
    (!publish || server.state === "published") &&
    same(
      parts(found, (key) => key),
      parts(form, (key) => base.variants[key].id),
    );
  return isOurs ? { form, version: server.version } : {};
}

type Options = {
  canEdit: boolean;
  canPrice: boolean;
  /** Also show it on the website once everything is saved */
  publish?: boolean;
  /** After every step that worked */
  onSaved: (baseline: Baseline) => void;
};

/** Saves a checked form in the order the API needs: docs/frontend.md §7.5. Stops at the first step that fails. */
export async function saveProduct(start: Baseline, form: ProductForm, options: Options): Promise<Baseline> {
  const { canEdit, canPrice, publish, onSaved } = options;
  const done: string[] = [];
  let base = start;
  let isPublished = false; // known only after looking for a change without an answer

  function keep(change: Partial<Baseline>, what?: string) {
    base = { ...base, ...change };
    if (what && !done.includes(what)) done.push(what);
    onSaved(base);
  }

  async function step<T>(work: () => Promise<T>, fieldInForm = (field: string) => field, unsure?: Baseline["unsure"]) {
    try {
      return await work();
    } catch (reason) {
      if (unsure && isUnclear(reason)) keep({ unsure });
      throw new SaveError(reason, done, fieldInForm);
    }
  }

  /**
   * Creates it once, also when an answer got lost: what was sent then goes first, unchanged and with its own key.
   * `from` in the answer is what the server has now. What was typed since is a change like any other.
   */
  async function createOnce<Body, From extends ProductForm | VariantRow>(
    what: string,
    now: { body: Body; from: From },
    send: (body: Body, key: string) => Promise<Saved>,
    fieldInForm: (field: string) => string,
  ): Promise<Saved & { from: From }> {
    const forget = () =>
      keep({ creating: Object.fromEntries(Object.entries(base.creating).filter(([name]) => name !== what)) });
    const body = JSON.stringify(now.body);
    const before = base.creating[what];
    if (before && before.body !== body) {
      try {
        const { id, version } = await send(JSON.parse(before.body) as Body, before.key);
        return { id, version, from: before.from as From };
      } catch (reason) {
        if (!isRefused(reason)) throw new SaveError(reason, done, fieldInForm);
        forget();
      }
    }
    const key = base.creating[what]?.key ?? uuid();
    keep({ creating: { ...base.creating, [what]: { key, body, from: now.from } } });
    try {
      const { id, version } = await send(now.body, key);
      return { id, version, from: now.from };
    } catch (reason) {
      if (isRefused(reason)) forget();
      throw new SaveError(reason, done, fieldInForm);
    }
  }

  /** The rows that are saved, in the order of the form */
  const withRow = (row: VariantRow) => {
    const saved = new Map(base.form.variants.map((old) => [old.key, old]));
    saved.set(row.key, row);
    const variants = form.variants.flatMap(({ key }) => saved.get(key) ?? []);
    return { ...base.form, variants };
  };

  if (base.unsure) {
    const server = await step(() => getProduct(base.id!));
    isPublished = server?.state === "published";
    keep({ ...(server && arrived(base, server)), unsure: undefined });
  }

  if (canEdit) {
    const fields = productFields(form);
    const basics = { ...form, photos: base.form.photos, specs: base.form.specs, variants: base.form.variants };
    const inForm = (field: string) => (field === "datasheetUploadId" ? "datasheet" : field);
    if (base.id === null) {
      const { id, version, from } = await createOnce("product", { body: fields, from: basics }, createProduct, inForm);
      keep({ id, version, form: from }, "the product details");
    }
    const before = productFields(base.form);
    const change = Object.fromEntries(
      Object.entries(fields).filter(([name, value]) => value !== before[name as keyof typeof before]),
    );
    if (Object.keys(change).length > 0) {
      const { version } = await step(() => updateProduct(base.id!, { version: base.version, ...change }), inForm, {
        form: basics,
      });
      keep({ version, form: basics }, "the product details");
    }
  }
  const id = base.id!;

  const inRow = (row: VariantRow) => (field: string) => `variants.${form.variants.indexOf(row)}.${field}`;

  for (const row of canEdit ? form.variants : []) {
    if (base.variants[row.key]) continue;
    const body = { ...variantFields(row), ...(canPrice && variantPrices(row)) };
    const send = (sent: typeof body, key: string) => createVariant(id, sent, key);
    const { from, ...saved } = await createOnce(row.key, { body, from: row }, send, inRow(row));
    keep({ variants: { ...base.variants, [row.key]: saved }, form: withRow(from) }, row.sku);
  }

  // those that go on first: a published product may not be without an active variant in between either
  for (const row of form.variants.toSorted((a, b) => Number(b.isActive) - Number(a.isActive))) {
    const before = () => base.form.variants.find((old) => old.key === row.key)!;
    const variant = () => base.variants[row.key];

    async function savePrices() {
      if (!canPrice || same(variantPrices(row), variantPrices(before()))) return;
      const next = withRow({ ...before(), ...variantPrices(row) });
      const saved = await step(
        () => updateVariantPrices(variant().id, { version: variant().version, ...variantPrices(row) }),
        inRow(row),
        { form: next, row: row.key },
      );
      keep({ variants: { ...base.variants, [row.key]: saved }, form: next }, row.sku);
    }
    async function saveFields() {
      if (!canEdit || same(variantFields(row), variantFields(before()))) return;
      const next = withRow({ ...row, ...variantPrices(before()) });
      const saved = await step(
        () => updateVariant(variant().id, { version: variant().version, ...variantFields(row) }),
        inRow(row),
        { form: next, row: row.key },
      );
      keep({ variants: { ...base.variants, [row.key]: saved }, form: next }, row.sku);
    }

    // a published product may never have an active variant without prices, not even for a moment
    if (row.isActive) {
      await savePrices();
      await saveFields();
    } else {
      await saveFields();
      await savePrices();
    }
  }

  if (canEdit) {
    const idOf = (key: string) => base.variants[key].id;
    const images = productImages(form.photos, idOf);
    if (!same(images, productImages(base.form.photos, idOf))) {
      const next = { ...base.form, photos: form.photos };
      const { version } = await step(
        () => saveProductImages(id, { version: base.version, images }),
        // the photo itself is no field, so what is wrong with it stands at its description
        (field) =>
          field
            .replace(/^images/, "photos")
            .replace(/variantId$/, "variant")
            .replace(/uploadId$/, "alt"),
        { form: next },
      );
      keep({ version, form: next }, "the photos");
    }
    const { specs } = form;
    if (!same(specs, base.form.specs)) {
      const next = { ...base.form, specs };
      const { version } = await step(() => saveProductSpecs(id, { version: base.version, specs }), undefined, {
        form: next,
      });
      keep({ version, form: next }, "the specifications");
    }
    if (publish && !isPublished) {
      const { version } = await step(() => setProductState(id, "publish", base.version), undefined, {
        form: base.form,
        publish: true,
      });
      keep({ version });
    }
  }
  return base;
}
