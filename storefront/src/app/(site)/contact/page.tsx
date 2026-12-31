import type { Metadata } from "next";

import { ContactForm } from "@/components/contact-form";

export const metadata: Metadata = {
  title: "Contact",
  description: "Write to Siddhi Vinayak Power Solutions in Palsana, Surat about products or site work.",
};

const PREPARE = [
  { title: "Buying products?", items: ["Product names or model numbers", "Sizes and quantities", "Where to deliver"] },
  { title: "Need site work?", items: ["What has to be done", "Transformer or panel rating, if you know it", "Site location and a few photos"] },
];

export default function ContactPage() {
  return (
    <div className="p-2 pt-28 min-[960px]:p-3 min-[960px]:pt-32">
      <div className="grid gap-2 min-[960px]:grid-cols-2 min-[960px]:gap-3">
        <div className="flex flex-col rounded-band bg-card p-6 min-[960px]:min-h-[680px] min-[960px]:p-14">
          <h1 className="text-[clamp(2.5rem,1.6rem+3.6vw,5rem)] leading-none font-bold tracking-[-0.05em]">Talk to us</h1>
          <p className="mt-5 max-w-[38ch] text-lg text-ink-2">Tell us what you need and we&apos;ll get back to you.</p>
          <ContactForm />
        </div>

        <div className="relative min-h-[420px] overflow-clip rounded-band bg-card">
          <iframe
            title="Map of our shop in Palsana, Surat"
            src="https://www.google.com/maps?q=Siddhi+Vinayak+Power+Solutions,+Palsana&z=15&output=embed"
            loading="lazy"
            referrerPolicy="no-referrer-when-downgrade"
            className="absolute inset-0 size-full border-0 [filter:invert(0.92)_hue-rotate(180deg)_saturate(0.6)]"
          />
        </div>
      </div>

      <section aria-labelledby="prepare-title" className="wrap py-16 min-[960px]:py-28">
        <h2 id="prepare-title" className="h-section">Have this ready and we can answer faster</h2>
        <div className="mt-10 grid gap-12 md:grid-cols-2 min-[960px]:gap-20">
          {PREPARE.map((p) => (
            <div key={p.title}>
              <h3 className="text-xl font-bold tracking-tight">{p.title}</h3>
              <ul className="mt-4">
                {p.items.map((x) => (
                  <li key={x} className="border-t border-line py-4 text-[17px] text-ink-2">
                    {x}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
