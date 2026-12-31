"use client";

import { useRouter } from "next/navigation";
import { ChevronDown } from "lucide-react";

import { LISTING_SORTS, toSearchString, type ListingQuery, type ListingSort } from "@/shared/schemas/listing";

const LABEL: Record<ListingSort, string> = {
  relevance: "Relevance",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
  newest: "Newest",
};

export function SortSelect({ basePath, query }: { basePath: string; query: ListingQuery }) {
  const router = useRouter();
  return (
    <label className="relative flex items-center gap-2 text-sm font-semibold text-grey-600">
      <span className="max-sm:sr-only">Sort</span>
      <select
        value={query.sort}
        onChange={(e) => {
          const next = { ...query, sort: e.target.value as ListingSort, page: 1 };
          router.push(`${basePath}${toSearchString(next)}`, { scroll: false });
        }}
        className="h-11 appearance-none rounded-control border border-border bg-surface pr-10 pl-3.5 text-[14.5px] font-semibold text-grey-900 transition-colors hover:border-grey-400 focus:border-grey-900 focus:outline-none"
      >
        {LISTING_SORTS.map((s) => (
          <option key={s} value={s}>
            {LABEL[s]}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 size-4 text-grey-500" strokeWidth={2} aria-hidden />
    </label>
  );
}
