"use client";

import { useSearchParams } from "next/navigation";

import { ContactForm } from "./contact-form";

/** "Request a site quote" links here with ?for=site: the same form, asking for what we need to price the work. */
export const ContactCardByLink = () => <ContactCard site={useSearchParams().get("for") === "site"} />;

export function ContactCard({ site }: { site: boolean }) {
  return (
    <div className="flex flex-col rounded-band border border-line bg-panel p-6 min-[960px]:min-h-[680px] min-[960px]:p-14">
      <h1 className="text-[clamp(2.5rem,1.6rem+3.6vw,5rem)] leading-none font-bold tracking-[-0.05em]">{site ? "Request a site quote" : "Talk to us"}</h1>
      <p className="mt-5 max-w-[38ch] text-lg text-ink-2">{site ? "Tell us where your site is and what has to be done. We'll get back to you about the price." : "Tell us what you need and we'll get back to you."}</p>
      <ContactForm {...(site && { message: "Where is the site, and what work is needed?", send: "Request a quote" })} />
    </div>
  );
}
