import type { ReactNode } from "react";
import { KeyValueList } from "@/components/crm/key-value-list";
import { Badge } from "@/components/ui/badge";
import { photoUrl, type ProductDetail } from "@/lib/crm-api";
import { formatDateInSentence, formatMoney } from "@/lib/format";
import { inclGst } from "@/shared/gst";
import { UNITS } from "./basics";
import { FileLink, Mono, Section, TWO_COLUMNS } from "./parts";
import { stockAndCost } from "./variants";

// The product as plain text, for whoever can't change it

type Props = { product: ProductDetail };

export function BasicDetails({ product }: Props) {
  return (
    <Section title="Basic info">
      <div className={TWO_COLUMNS}>
        <KeyValueList
          rows={[
            ["Name", product.name],
            ["Address on the website", <Mono key="slug">{product.slug}</Mono>],
            ["Brand", product.brandName],
            ["Category", product.categoryName],
            ["Model number", product.modelNumber],
            ["Sold by the", UNITS.find(({ value }) => value === product.unit)?.label],
          ]}
        />
      </div>
      {product.shortDescription && <p>{product.shortDescription}</p>}
      {product.description && <p className="wrap-anywhere whitespace-pre-line">{product.description}</p>}
      {product.datasheet && <FileLink url={product.datasheet.url} name={product.datasheet.name} />}
    </Section>
  );
}

export function PhotoDetails({ product: { images, variants } }: Props) {
  return (
    <Section title="Photos">
      {images.length === 0 && <p className="text-text-secondary">No photos yet.</p>}
      {images.length > 0 && (
        <ol className="grid grid-cols-2 gap-3 @lg:grid-cols-4">
          {images.map(({ uploadId, url, alt, variantId }, index) => (
            <li key={uploadId} className="text-sm">
              <a href={photoUrl(url, 1600)} target="_blank" rel="noreferrer" className="block rounded-field">
                {/* eslint-disable-next-line @next/next/no-img-element -- a static export has no image optimizer */}
                <img
                  src={photoUrl(url, 320)}
                  alt={alt ?? `Photo ${index + 1}`}
                  className="aspect-square w-full rounded-field bg-bg-muted object-contain"
                />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
              {index === 0 && <span className="mt-1 block font-semibold">Main photo</span>}
              {variantId && (
                <span className="mt-1 block text-text-secondary">
                  {variants.find(({ id }) => id === variantId)?.label}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}

export function SpecDetails({ product: { specs } }: Props) {
  return (
    <Section title="Specifications">
      {specs.length === 0 && <p className="text-text-secondary">No specifications yet.</p>}
      {specs.length > 0 && (
        <div className={TWO_COLUMNS}>
          <KeyValueList rows={specs.map(({ name, value }) => [name, value])} />
        </div>
      )}
    </Section>
  );
}

export function VariantDetails({ product: { variants, gstRateBp, unit } }: Props) {
  const price = (paise: number | null) =>
    paise === null ? "Not set" : `${formatMoney(paise)} · ${formatMoney(inclGst(paise, gstRateBp))} incl. GST`;
  return (
    <Section title="Variants">
      {variants.length === 0 && <p className="text-text-secondary">No variants yet.</p>}
      {variants.length > 0 && (
        <ul className="flex flex-col gap-4">
          {variants.map((variant) => (
            <li key={variant.id} className={`rounded-field bg-bg-muted p-3 md:p-4 ${TWO_COLUMNS}`}>
              <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="font-semibold wrap-anywhere">{variant.label}</h3>
                {!variant.isActive && <Badge tone="neutral">Switched off</Badge>}
              </div>
              <KeyValueList
                rows={[
                  ["SKU", <Mono key="sku">{variant.sku}</Mono>],
                  ...variant.options.map(({ name, value }): [string, string] => [name, value]),
                  ["Customer price", price(variant.customerPricePaise)],
                  ["Retailer price", price(variant.retailerPricePaise)],
                  ["MRP", variant.mrpPaise !== null && price(variant.mrpPaise)],
                  ...stockAndCost(variant, unit),
                ]}
              />
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

export function TaxDetails({ product }: Props) {
  return (
    <Section title="Tax">
      <KeyValueList
        rows={[
          ["HSN code", product.hsnCode],
          ["GST rate", `${product.gstRateBp / 100}%`],
        ]}
      />
    </Section>
  );
}

const VISIBLE = { draft: "No, it is a draft", published: "Yes", archived: "No, it is archived" };

/** `children`: what it still needs before it can be on the website */
export function VisibilityDetails({ product, children }: Props & { children?: ReactNode }) {
  return (
    <Section id="visibility" title="Visibility">
      {children}
      <KeyValueList rows={[["On the website", VISIBLE[product.state]], ...historyRows(product)]} />
    </Section>
  );
}

export const historyRows = ({ publishedAt, updatedAt, updatedBy }: ProductDetail): [string, string | null][] => [
  ["First published", publishedAt && formatDateInSentence(publishedAt)],
  ["Last changed", formatDateInSentence(updatedAt) + (updatedBy ? ` by ${updatedBy}` : "")],
];
