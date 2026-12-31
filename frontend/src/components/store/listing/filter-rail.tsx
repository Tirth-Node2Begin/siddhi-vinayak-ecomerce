import Link from "next/link";
import { Check } from "lucide-react";

import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/store-format";
import { Button } from "@/components/store/ui/button";
import { listingChange, toSearchString, type ListingQuery } from "@/shared/schemas/listing";
import type { FacetValue, ListingFacets } from "@/shared/types/catalog";

function FacetLink({ href, facet }: { href: string; facet: FacetValue }) {
  return (
    <Link
      href={href}
      scroll={false}
      className="group/facet flex min-h-10 items-center gap-3 rounded-tag px-2 -mx-2 text-[14.5px] text-grey-800 transition-colors hover:bg-grey-50"
    >
      <span
        aria-hidden
        className={cn(
          "grid size-[18px] flex-none place-items-center rounded-[5px] border transition-colors",
          facet.selected ? "border-grey-900 bg-grey-900 text-grey-0" : "border-border-input bg-surface group-hover/facet:border-grey-700",
        )}
      >
        {facet.selected && <Check className="size-3" strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1 truncate">
        {facet.label}
        {facet.selected && <span className="sr-only"> (selected, select to remove)</span>}
      </span>
      <span className="text-[13px] text-grey-500 tabular">{facet.count}</span>
    </Link>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-b border-border-soft py-5 first:pt-0 last:border-b-0">
      <h3 className="mb-2 text-xs font-bold tracking-[0.08em] text-grey-500 uppercase">{title}</h3>
      {children}
    </section>
  );
}

/**
 * Filters as plain links: they work before JavaScript loads, every state has
 * its own shareable URL, and the back button undoes a change.
 */
export function FilterRail({
  basePath,
  query,
  facets,
  categoryTitle = "Category",
}: {
  basePath: string;
  query: ListingQuery;
  facets: ListingFacets;
  categoryTitle?: string;
}) {
  const href = (q: ListingQuery) => `${basePath}${toSearchString(q)}`;
  const minRupees = facets.price ? Math.floor(facets.price.min / 100) : undefined;
  const maxRupees = facets.price ? Math.ceil(facets.price.max / 100) : undefined;
  const keep = { ...query, min: undefined, max: undefined, page: 1 };
  const hidden = [...new URLSearchParams(toSearchString(keep).slice(1)).entries()];

  return (
    <div>
      {facets.categories.length > 0 && (
        <Section title={categoryTitle}>
          <ul>
            {facets.categories.map((f) => (
              <li key={f.value}>
                <FacetLink href={href(listingChange.toggleCat(query, f.value))} facet={f} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {facets.brands.length > 0 && (
        <Section title="Brand">
          <ul>
            {facets.brands.map((f) => (
              <li key={f.value}>
                <FacetLink href={href(listingChange.toggleBrand(query, f.value))} facet={f} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {facets.options.map((opt) => (
        <Section key={opt.name} title={opt.name}>
          <ul>
            {opt.values.map((f) => (
              <li key={f.value}>
                <FacetLink href={href(listingChange.toggleOpt(query, opt.name, f.value))} facet={f} />
              </li>
            ))}
          </ul>
        </Section>
      ))}

      {facets.price && (
        <Section title="Price (₹)">
          <form action={basePath} method="get" className="grid gap-3">
            {hidden.map(([k, v], i) => (
              <input key={`${k}-${i}`} type="hidden" name={k} value={v} />
            ))}
            <div className="grid grid-cols-2 gap-2.5">
              <label className="grid gap-1 text-[13px] font-semibold text-grey-600">
                Min
                <input
                  name="min"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  defaultValue={query.min}
                  placeholder={minRupees !== undefined ? String(minRupees) : undefined}
                  className="h-11 rounded-control border border-border-input bg-surface px-3 text-[15px] font-normal text-grey-900 tabular focus:border-grey-900 focus:outline-none"
                />
              </label>
              <label className="grid gap-1 text-[13px] font-semibold text-grey-600">
                Max
                <input
                  name="max"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  defaultValue={query.max}
                  placeholder={maxRupees !== undefined ? String(maxRupees) : undefined}
                  className="h-11 rounded-control border border-border-input bg-surface px-3 text-[15px] font-normal text-grey-900 tabular focus:border-grey-900 focus:outline-none"
                />
              </label>
            </div>
            {facets.price && (
              <p className="text-[12.5px] text-grey-500">
                Range here: {formatMoney(facets.price.min)} – {formatMoney(facets.price.max)}
              </p>
            )}
            <Button type="submit" variant="secondary" size="sm" className="w-full">
              Apply price
            </Button>
          </form>
        </Section>
      )}
    </div>
  );
}
