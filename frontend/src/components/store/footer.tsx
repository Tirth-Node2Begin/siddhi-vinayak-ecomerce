import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";

import { Logo } from "@/components/store/logo";
import { formatPhone } from "@/lib/store-format";
import type { PublicSettings } from "@/server/services/settings.service";
import type { CategoryNode } from "@/shared/types/catalog";

const HELP = [
  { href: "/account/orders", label: "Track your order" },
  { href: "/policies/shipping", label: "Shipping policy" },
  { href: "/policies/returns", label: "Returns & refunds" },
  { href: "/policies/cancellation", label: "Cancellation" },
  { href: "/contact", label: "Contact us" },
];

const COMPANY = [
  { href: "/about", label: "About us" },
  { href: "/#services", label: "Services" },
  { href: "/signup/retailer", label: "Become a retailer" },
  { href: "/policies/terms", label: "Terms of use" },
  { href: "/policies/privacy", label: "Privacy policy" },
];

const PAYMENTS = ["UPI", "RuPay", "Visa", "Mastercard", "Net banking"];

function FooterColumn({ title, links }: { title: string; links: { href: string; label: string }[] }) {
  return (
    <div>
      <h2 className="mb-4 text-[15px] font-bold tracking-normal text-white">{title}</h2>
      <ul className="grid gap-2.5 text-[14.5px]">
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="transition-colors hover:text-white">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SiteFooter({
  company,
  categories,
  year,
  sampleNotice,
}: {
  company: PublicSettings["company"];
  categories: CategoryNode[];
  year: number;
  sampleNotice: boolean;
}) {
  const a = company.address;
  return (
    <footer className="on-dark bg-grey-950 pt-[72px] text-grey-300 max-md:pb-16">
      <div className="page-wrap">
        <div className="grid grid-cols-2 gap-10 pb-12 md:grid-cols-[1.4fr_repeat(3,minmax(0,1fr))]">
          <div className="col-span-2 md:col-span-1">
            <Logo inverse />
            <p className="mt-4 max-w-[38ch] text-[14.5px] leading-[1.7]">
              Industrial electrical products and contracting for factories, contractors and panel builders.{" "}
              {company.tagline}
            </p>
            <address className="mt-[18px] grid gap-2.5 text-[14.5px] not-italic">
              <span className="flex gap-2.5">
                <MapPin className="mt-0.5 size-[18px] flex-none text-red-400" strokeWidth={1.75} aria-hidden />
                <span>
                  {a.line1}, {a.line2}, {a.city}, {a.state} {a.pincode}
                </span>
              </span>
              <span className="flex items-center gap-2.5">
                <Phone className="size-[18px] flex-none text-red-400" strokeWidth={1.75} aria-hidden />
                <span className="tabular">{formatPhone(company.phone)}</span>
              </span>
              <a href={`mailto:${company.email}`} className="flex items-center gap-2.5 transition-colors hover:text-white">
                <Mail className="size-[18px] flex-none text-red-400" strokeWidth={1.75} aria-hidden />
                {company.email}
              </a>
            </address>
          </div>
          <FooterColumn title="Shop" links={categories.map((c) => ({ href: `/category/${c.slug}`, label: c.name }))} />
          <FooterColumn title="Help" links={HELP} />
          <div className="col-span-2 sm:col-span-1">
            <FooterColumn title="Company" links={COMPANY} />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-grey-800 py-5 text-[13px]">
          <span>
            © {year} {company.legalName}
          </span>
          <ul aria-label="Payment methods we accept" className="flex flex-wrap gap-2">
            {PAYMENTS.map((p) => (
              <li key={p} className="rounded-chip border border-grey-700 px-2.5 py-1 text-xs font-semibold text-grey-100">
                {p}
              </li>
            ))}
          </ul>
        </div>
      </div>
      {sampleNotice && (
        <p className="bg-black/40 py-3 text-center text-[12.5px] text-grey-400">
          Sample catalogue: prices, stock and photos are placeholders until Siddhi Vinayak&rsquo;s own product list is loaded.
        </p>
      )}
    </footer>
  );
}
