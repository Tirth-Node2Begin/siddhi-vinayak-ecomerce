"use client";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { LINKS } from "@/data/store";
import { useCatalogue } from "@/lib/catalogue-context";

import { Reveal } from "./reveal";

/** Phone and email are plain text by decision (frontend.md section 6): no call or WhatsApp links. */
export function Contact() {
  const { company } = useCatalogue();
  return (
    <section id="contact" className="wrap section">
      <Reveal className="grid gap-10 rounded-band bg-raised p-6 min-[960px]:grid-cols-[1.2fr_1fr] min-[960px]:gap-16 min-[960px]:p-14">
        <div>
          <h2 className="h-section max-w-[14ch]">Tell us what your site needs</h2>
          <p className="mt-4 max-w-[42ch] text-[17px] leading-relaxed text-ink-2">Call or email with your product list or the work you want done, or visit us in Palsana.</p>
        </div>
        <address className="not-italic">
          <p className="text-[clamp(1.75rem,1.2rem+1.8vw,2.5rem)] font-bold tracking-tight tabular-nums">{company?.phone ?? "\u00a0"}</p>
          <p className="mt-1 text-[17px]">{company?.email ?? "\u00a0"}</p>
          <p className="mt-6 max-w-[38ch] border-t border-line-strong/40 pt-6 leading-relaxed text-ink-2">{company?.address ?? "\u00a0"}</p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            <Link href="/contact?for=site" className="btn btn-red">
              Request a site quote
            </Link>
            <a href={LINKS.map} target="_blank" rel="noreferrer" className="btn border border-line-strong bg-card hover:bg-panel">
              Open in Google Maps
              <ArrowUpRight size={18} strokeWidth={1.75} />
            </a>
          </div>
        </address>
      </Reveal>
    </section>
  );
}
