import Link from "next/link";
import { ChevronRight } from "lucide-react";

export type Crumb = { href: string; label: string };

/** Breadcrumb trail plus BreadcrumbList JSON-LD (frontend.md §16). */
export function Breadcrumbs({ items, origin }: { items: Crumb[]; origin: string }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.label, item: new URL(c.href, origin).toString() })),
  };
  return (
    <nav aria-label="Breadcrumb">
      <ol className="flex flex-wrap items-center gap-1.5 text-[13.5px] text-grey-500">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={c.href} className="flex items-center gap-1.5">
              {last ? (
                <span aria-current="page" className="font-semibold text-grey-800">
                  {c.label}
                </span>
              ) : (
                <>
                  <Link href={c.href} className="hover:text-grey-900 hover:underline hover:underline-offset-2">
                    {c.label}
                  </Link>
                  <ChevronRight className="size-3.5 text-grey-400" strokeWidth={2} aria-hidden />
                </>
              )}
            </li>
          );
        })}
      </ol>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </nav>
  );
}
