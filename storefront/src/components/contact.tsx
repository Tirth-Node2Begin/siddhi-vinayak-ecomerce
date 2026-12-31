import { ArrowUpRight } from "lucide-react";

import { COMPANY } from "@/data/store";

import { Reveal } from "./reveal";

/** Phone and email are plain text by decision (frontend.md section 6): no call or WhatsApp links. */
export function Contact() {
  return (
    <section id="contact" className="wrap section">
      <Reveal className="grid gap-10 rounded-band bg-card p-6 min-[960px]:grid-cols-[1.2fr_1fr] min-[960px]:gap-16 min-[960px]:p-14">
        <div>
          <h2 className="h-section max-w-[14ch]">Tell us what your site needs</h2>
          <p className="mt-4 max-w-[42ch] text-[17px] leading-relaxed text-ink-2">Call or email with your product list or the work you want done, or visit us in Palsana.</p>
        </div>
        <address className="not-italic">
          <p className="text-[clamp(1.75rem,1.2rem+1.8vw,2.5rem)] font-bold tracking-tight tabular-nums">{COMPANY.phone}</p>
          <p className="mt-1 text-[17px]">{COMPANY.email}</p>
          <p className="mt-6 max-w-[38ch] border-t border-line pt-6 leading-relaxed text-ink-2">{COMPANY.address}</p>
          <a href={COMPANY.map} target="_blank" rel="noreferrer" className="btn btn-red mt-6">
            Open in Google Maps
            <ArrowUpRight size={18} strokeWidth={1.75} />
          </a>
        </address>
      </Reveal>
    </section>
  );
}
