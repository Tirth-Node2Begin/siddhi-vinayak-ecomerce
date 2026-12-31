import Link from "next/link";
import { LayoutGrid, List, X } from "lucide-react";

import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/store-format";
import { getViewer } from "@/server/auth/viewer";
import { listProducts, type ListingScope } from "@/server/services/catalog.service";
import { hasActiveFilters, listingChange, parseListingQuery, toSearchString, type ListingView } from "@/shared/schemas/listing";
import { Button } from "@/components/store/ui/button";
import { ProductCard } from "@/components/store/product-card";
import { FilterRail } from "@/components/store/listing/filter-rail";
import { FilterSheet } from "@/components/store/listing/filter-sheet";
import { Pagination } from "@/components/store/listing/pagination";
import { ProductRow } from "@/components/store/listing/product-row";
import { SortSelect } from "@/components/store/listing/sort-select";

type Props = {
  scope: ListingScope;
  basePath: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  defaultView: ListingView;
  categoryTitle?: string;
};

/**
 * Results for a listing page. Reads the URL filters and the viewer, so it is
 * rendered per request inside <Suspense>; the page header stays static.
 */
export async function ListingResults({ scope, basePath, searchParams, defaultView, categoryTitle }: Props) {
  const query = parseListingQuery(await searchParams);
  const viewer = await getViewer();
  const result = await listProducts(scope, query, viewer);
  const view = query.view ?? defaultView;
  const href = (q: typeof query) => `${basePath}${toSearchString(q)}`;
  const first = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const last = Math.min(result.page * result.pageSize, result.total);

  // Removable chips for what's applied.
  const chips: { label: string; href: string }[] = [
    ...result.facets.categories.filter((f) => f.selected).map((f) => ({ label: f.label, href: href(listingChange.toggleCat(query, f.value)) })),
    ...result.facets.brands.filter((f) => f.selected).map((f) => ({ label: f.label, href: href(listingChange.toggleBrand(query, f.value)) })),
    ...Object.entries(query.opts).flatMap(([name, values]) =>
      values.map((v) => ({ label: `${name}: ${v}`, href: href(listingChange.toggleOpt(query, name, v)) })),
    ),
    ...(query.min !== undefined || query.max !== undefined
      ? [
          {
            label:
              query.min !== undefined && query.max !== undefined
                ? `${formatMoney(query.min * 100)} – ${formatMoney(query.max * 100)}`
                : query.min !== undefined
                  ? `From ${formatMoney(query.min * 100)}`
                  : `Up to ${formatMoney((query.max ?? 0) * 100)}`,
            href: href(listingChange.clearPrice(query)),
          },
        ]
      : []),
  ];

  const rail = <FilterRail basePath={basePath} query={query} facets={result.facets} categoryTitle={categoryTitle} />;

  return (
    <div className="grid gap-8 md:grid-cols-[248px_minmax(0,1fr)] lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-10">
      <aside aria-label="Filters" className="hidden md:block">
        {rail}
      </aside>

      <div className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-soft pb-4">
          <p className="text-[14.5px] text-grey-600" aria-live="polite">
            {result.total === 0 ? (
              "No products"
            ) : (
              <>
                Showing <b className="font-semibold text-grey-900 tabular">{first}–{last}</b> of{" "}
                <b className="font-semibold text-grey-900 tabular">{result.total}</b> {result.total === 1 ? "product" : "products"}
              </>
            )}
          </p>
          <div className="flex items-center gap-2">
            <FilterSheet activeCount={chips.length} total={result.total}>
              {rail}
            </FilterSheet>
            <SortSelect basePath={basePath} query={query} />
            <div className="hidden items-center rounded-control border border-border p-1 sm:flex" role="group" aria-label="Layout">
              {(["grid", "list"] as const).map((v) => {
                const Icon = v === "grid" ? LayoutGrid : List;
                const on = view === v;
                return (
                  <Link
                    key={v}
                    href={href(listingChange.view(query, v))}
                    scroll={false}
                    aria-label={v === "grid" ? "Grid view" : "List view"}
                    aria-current={on ? "true" : undefined}
                    className={cn(
                      "grid size-9 place-items-center rounded-tag transition-colors",
                      on ? "bg-grey-900 text-grey-0" : "text-grey-600 hover:bg-grey-50 hover:text-grey-900",
                    )}
                  >
                    <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden />
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {chips.length > 0 && (
          <ul className="flex flex-wrap items-center gap-2 pt-4" aria-label="Applied filters">
            {chips.map((c) => (
              <li key={c.href}>
                <Link
                  href={c.href}
                  scroll={false}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-grey-100 pr-2.5 pl-3.5 text-[13.5px] font-semibold text-grey-800 transition-colors hover:bg-grey-200"
                >
                  {c.label}
                  <X className="size-3.5" strokeWidth={2.5} aria-hidden />
                  <span className="sr-only">(remove filter)</span>
                </Link>
              </li>
            ))}
            <li>
              <Link href={href(listingChange.clearAll(query))} scroll={false} className="px-2 text-[13.5px] font-bold text-grey-900 underline underline-offset-2">
                Clear all
              </Link>
            </li>
          </ul>
        )}

        {result.total === 0 ? (
          <div className="mt-8 flex flex-col items-start gap-4 rounded-card border border-dashed border-border bg-grey-25 px-6 py-12 sm:items-center sm:text-center">
            <p className="text-lg font-bold">No products match these filters</p>
            <p className="max-w-[46ch] text-[15px] text-grey-600">
              Try removing a filter, or browse all products.
            </p>
            <div className="flex flex-wrap gap-3">
              {hasActiveFilters(query) && (
                <Button asChild variant="dark" size="md">
                  <Link href={href(listingChange.clearAll(query))} scroll={false}>
                    Clear filters
                  </Link>
                </Button>
              )}
              <Button asChild variant="secondary" size="md">
                <Link href="/products">Browse all products</Link>
              </Button>
            </div>
          </div>
        ) : view === "list" ? (
          <ul className="mt-5 grid gap-3">
            {result.items.map((p) => (
              <li key={p.id}>
                <ProductRow product={p} />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="mt-5 grid grid-cols-2 gap-[14px] md:gap-5 lg:grid-cols-3">
            {result.items.map((p) => (
              <li key={p.id} className="flex flex-col [&>article]:flex-1">
                <ProductCard product={p} />
              </li>
            ))}
          </ul>
        )}

        <Pagination basePath={basePath} query={query} page={result.page} pageCount={result.pageCount} />
      </div>
    </div>
  );
}

export function ListingSkeleton() {
  return (
    <div className="grid gap-8 md:grid-cols-[248px_minmax(0,1fr)] lg:grid-cols-[264px_minmax(0,1fr)] lg:gap-10" aria-hidden>
      <div className="hidden space-y-6 md:block">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-3">
            <div className="h-3 w-20 rounded bg-grey-100" />
            {[0, 1, 2, 3].map((j) => (
              <div key={j} className="h-5 rounded bg-grey-50" />
            ))}
          </div>
        ))}
      </div>
      <div>
        <div className="h-11 border-b border-border-soft pb-4">
          <div className="h-4 w-48 rounded bg-grey-100" />
        </div>
        <ul className="mt-5 grid grid-cols-2 gap-[14px] md:gap-5 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="overflow-hidden rounded-card border border-border-soft">
              <div className="aspect-square animate-pulse bg-grey-100" />
              <div className="space-y-3 p-4">
                <div className="h-3 w-20 rounded bg-grey-100" />
                <div className="h-4 w-4/5 rounded bg-grey-100" />
                <div className="h-[46px] rounded-control bg-grey-100" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
