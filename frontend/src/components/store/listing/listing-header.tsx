import Link from "next/link";

import { Breadcrumbs, type Crumb } from "@/components/store/breadcrumbs";

/** Static top of a listing page: breadcrumbs, title, blurb, sub-category chips. */
export function ListingHeader({
  crumbs,
  origin,
  eyebrow,
  title,
  blurb,
  links,
}: {
  crumbs: Crumb[];
  origin: string;
  eyebrow?: string;
  title: string;
  blurb?: string;
  links?: { href: string; label: string; current?: boolean }[];
}) {
  return (
    <header className="page-wrap pt-6 pb-8 md:pt-8 md:pb-10">
      <Breadcrumbs items={crumbs} origin={origin} />
      {eyebrow && <p className="eyebrow mt-6 text-red-400">{eyebrow}</p>}
      <h1 className={eyebrow ? "mt-2 text-[32px] leading-[1.08] font-extrabold md:text-[44px]" : "mt-6 text-[32px] leading-[1.08] font-extrabold md:text-[44px]"}>
        {title}
      </h1>
      {blurb && <p className="mt-3 max-w-[60ch] text-[17px] text-grey-600">{blurb}</p>}
      {links && links.length > 0 && (
        <ul className="no-scrollbar -mx-5 mt-6 flex gap-2 overflow-x-auto px-5 md:mx-0 md:flex-wrap md:px-0" data-lenis-prevent>
          {links.map((l) => (
            <li key={l.href} className="flex-none">
              <Link
                href={l.href}
                aria-current={l.current ? "page" : undefined}
                className={
                  l.current
                    ? "inline-flex h-10 items-center rounded-full bg-grey-900 px-4 text-[14.5px] font-semibold text-grey-0"
                    : "inline-flex h-10 items-center rounded-full border border-border bg-surface px-4 text-[14.5px] font-semibold text-grey-800 transition-colors hover:border-grey-400 hover:text-grey-900"
                }
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </header>
  );
}
