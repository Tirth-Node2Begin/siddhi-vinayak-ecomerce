import Image from "next/image";
import Link from "next/link";
import { Check, ShieldCheck } from "lucide-react";

import { ArrowNudge, Button } from "@/components/store/ui/button";
import { Reveal } from "@/components/motion/reveal";

const POINTS = [
  "Lower retailer prices across the whole store",
  "GST invoice in your firm's name for input credit",
  "One account for repeat orders and tracking",
];

/** Charcoal band inviting shops and contractors to apply for trade prices. */
export function BusinessBand() {
  return (
    <section id="business" aria-labelledby="biz-title">
      <div className="page-wrap">
        <Reveal>
          <div className="on-dark grid min-h-[440px] overflow-hidden rounded-band bg-grey-900 text-white md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
            <div className="flex flex-col justify-center gap-5 px-[26px] py-9 md:px-[52px] md:py-14">
              <p className="eyebrow text-red-400">For retailers &amp; contractors</p>
              <h2 id="biz-title" className="text-[30px] leading-[1.08] font-extrabold md:text-[clamp(30px,3.2vw,44px)]">
                Buying for your business? Get retailer prices.
              </h2>
              <p className="max-w-[44ch] text-[17px] text-grey-300">
                Register your shop or firm with GSTIN and PAN. Once approved, every product shows your business price.
              </p>
              <ul className="my-1 grid gap-3">
                {POINTS.map((p) => (
                  <li key={p} className="flex items-start gap-3 text-grey-100">
                    <Check className="mt-px size-[22px] flex-none text-red-400" strokeWidth={1.75} aria-hidden />
                    {p}
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-3">
                <Button asChild variant="action" size="lg">
                  <Link href="/signup/retailer">
                    Apply as a retailer
                    <ArrowNudge />
                  </Link>
                </Button>
                <Button asChild variant="ghost-inverse" size="lg">
                  <Link href="/login">Already approved? Log in</Link>
                </Button>
              </div>
            </div>
            <div className="relative min-h-[300px]">
              <Image
                src="/images/sample/breakers-test.jpg"
                alt="Electrician testing circuit breakers in a panel"
                fill
                sizes="(min-width: 960px) 50vw, 100vw"
                className="object-cover"
              />
              <div className="absolute bottom-6 left-6 flex max-w-[320px] items-center gap-3.5 rounded-tile border border-white/10 bg-grey-900 px-[18px] py-4 text-white shadow-[0_20px_40px_-20px_rgb(0_0_0/0.5)] max-sm:right-6">
                <span className="grid size-11 flex-none place-items-center rounded-control bg-success-bg text-success">
                  <ShieldCheck className="size-[22px]" strokeWidth={1.75} aria-hidden />
                </span>
                <span>
                  <b className="block text-[15px]">We check every application</b>
                  <small className="text-[13px] text-grey-300">Our team reviews your GST and PAN documents</small>
                </span>
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
