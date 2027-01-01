import Link from "next/link";
import type { CatalogueEntry } from "@/lib/crm-api";

const LINK =
  "-mx-2 inline-flex min-h-9 items-center rounded-field px-2 whitespace-nowrap transition hover:bg-bg-muted pointer-coarse:min-h-11";

/** How many products a category has, leading to exactly those in Products. */
export function ProductCounts({ entry }: { entry: CatalogueEntry }) {
  const { id, name, productCount, archivedCount } = entry;
  const href = `/crm/products/?category=${id}`;
  const count = `${productCount.toLocaleString("en-IN")} ${productCount === 1 ? "product" : "products"}`;
  const archived = `${archivedCount.toLocaleString("en-IN")} archived`;
  return (
    <span className="flex flex-wrap items-center gap-x-4 @[52rem]:flex-nowrap">
      {productCount > 0 ? (
        <Link href={href} aria-label={`${count} in ${name}`} className={LINK}>
          {count}
        </Link>
      ) : (
        count
      )}
      {archivedCount > 0 && (
        <Link href={`${href}&state=archived`} aria-label={`${archived} in ${name}`} className={LINK}>
          + {archived}
        </Link>
      )}
    </span>
  );
}
