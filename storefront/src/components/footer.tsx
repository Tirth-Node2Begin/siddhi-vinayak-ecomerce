"use client";

import Link from "next/link";

import { LINKS, SERVICES } from "@/data/store";
import { useCatalogue } from "@/lib/catalogue-context";

import { Logo } from "./logo";

const COLUMNS = [
  { title: "Services", links: SERVICES.map((s) => [`/services#${s.id}`, s.name]) },
  {
    title: "Company",
    links: [
      ["/about", "About us"],
      ["/contact", "Contact"],
      [LINKS.instagram, "Instagram"],
      ["/account", "Your account"],
    ],
  },
];

/** The phone number and the categories come from the CRM. */
export function Footer() {
  const { company, categories } = useCatalogue();
  const products = { title: "Products", links: categories.length ? categories.map((c) => [`/products?category=${c.slug}`, c.name]) : [["/products", "All products"]] };
  return (
    <footer className="p-2 pt-8 min-[960px]:p-3 min-[960px]:pt-10">
      <div className="on-red overflow-clip rounded-band bg-red-900">
        <div className="wrap grid gap-12 pt-12 pb-10 min-[960px]:grid-cols-[1.3fr_2fr] min-[960px]:pt-20">
          <div>
            <Logo />
            <p className="mt-6 max-w-[32ch] text-[15px] leading-relaxed text-ink-2">Industrial electrical supplier and contractor in Palsana, Surat.</p>
            {company && (
              <p className="mt-5 text-[15px] leading-relaxed">
                {company.phone}
                <br />
                {company.email}
              </p>
            )}
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-10 sm:grid-cols-3">
            {[products, ...COLUMNS].map((col) => (
              <div key={col.title}>
                <h2 className="text-sm text-ink-3">{col.title}</h2>
                <ul className="mt-3">
                  {col.links.map(([href, label]) => (
                    <li key={label}>
                      <Link href={href!} className="inline-flex min-h-10 items-center text-[15px] underline-offset-4 hover:underline">
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <p className="wrap flex flex-wrap justify-between gap-x-8 gap-y-2 border-t border-line py-6 text-sm text-ink-3">
          <span suppressHydrationWarning>© {new Date().getFullYear()} Siddhi Vinayak Power Solutions Pvt. Ltd.</span>
          <span>24/7 Industrial Power Solutions</span>
        </p>
      </div>
    </footer>
  );
}
