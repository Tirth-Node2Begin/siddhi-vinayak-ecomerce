import Link from "next/link";

import { getCatalogue } from "@/lib/catalogue";

/**
 * The top of the home page: who we are, the two ways to start, and the categories.
 * Kept low so that products show without scrolling, and never faded in, so it is there before any JavaScript.
 */
export async function Intro() {
  const { categories } = await getCatalogue();
  return (
    <div className="wrap pt-[92px] min-[960px]:pt-[104px]">
      <section aria-label="Introduction" className="on-red flex flex-wrap items-center justify-between gap-x-8 gap-y-2 rounded-card bg-red-600 px-4 pt-2.5 pb-3 min-[768px]:flex-nowrap min-[768px]:px-5 min-[768px]:py-3 min-[960px]:min-h-28 min-[960px]:rounded-band min-[960px]:px-10 min-[1280px]:min-h-[152px] short:min-h-24!">
        <div>
          <h1 className="text-[26px] leading-none font-bold tracking-[-0.04em] min-[768px]:text-[28px] min-[1280px]:text-[44px] short:min-[1280px]:text-[32px]">Powering industries efficiently</h1>
          <p className="mt-1.5 text-[15px] text-ink-2 max-[767px]:hidden min-[1280px]:mt-3 min-[1280px]:text-[17px] short:min-[1280px]:mt-1.5">Cable, lights, fans and panels, and the site work around them.</p>
        </div>
        <div className="flex flex-none gap-2.5">
          <Link href="/products" className="btn border border-line-strong hover:bg-raised max-[959px]:hidden">
            Browse products
          </Link>
          {/* Lower on phones, for the sake of the products. The part before it is as high as a thumb needs. */}
          <Link href="/contact?for=site" className="btn btn-red relative before:absolute before:inset-x-0 before:-inset-y-1 max-[767px]:min-h-9 max-[767px]:px-4">
            Request a site quote
          </Link>
        </div>
      </section>

      {categories.length > 0 && (
        <nav aria-label="Product categories" className="no-scrollbar -mx-5 mt-0.5 overflow-x-auto px-5 py-1 min-[768px]:mt-2.5 min-[960px]:-mx-8 min-[960px]:px-8">
          <ul className="flex w-max gap-2">
            {[{ slug: "", name: "All products" }, ...categories].map((c) => (
              <li key={c.slug}>
                <Link href={c.slug ? `/products?category=${c.slug}` : "/products"} className="pill">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );
}
