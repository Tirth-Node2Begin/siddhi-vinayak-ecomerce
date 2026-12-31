import Image from "next/image";

import { formatMoney } from "@/lib/store-format";
import { Reveal } from "@/components/motion/reveal";
import { Icon } from "@/components/store/icons";
import { SectionHeading } from "@/components/store/home/section-heading";
import { MAINTENANCE_PACKAGE, SERVICES } from "@/content/home";

/** Contracting services (an enquiry form comes in info.md phase 2). */
export function ServicesSection() {
  const pkg = MAINTENANCE_PACKAGE;
  return (
    <section id="services" aria-labelledby="svc-title" className="bg-grey-50 py-[60px] md:py-[84px]">
      <div className="page-wrap">
        <Reveal>
          <SectionHeading
            id="svc-title"
            eyebrow="Services"
            title="More than a store: we build and maintain power"
            text="From 11 kV switchyards to earthing pits, our engineers install, test and service electrical systems for industries."
          />
        </Reveal>
        <div className="grid gap-7 md:grid-cols-2">
          <Reveal className="relative min-h-[560px] overflow-hidden rounded-band md:min-h-[520px]">
            <Image
              src="/images/sample/substation.jpg"
              alt="Transformer at an electrical substation"
              fill
              sizes="(min-width: 960px) 50vw, 100vw"
              className="object-cover"
            />
            <div className="absolute inset-x-3.5 bottom-3.5 rounded-card bg-surface p-[18px] shadow-[0_24px_48px_-24px_rgb(0_0_0/0.45)] sm:inset-x-6 sm:bottom-6 sm:px-6 sm:py-[22px]">
              <p className="eyebrow mb-1.5 text-red-400">Maintenance package</p>
              <h3 className="text-xl font-extrabold">{pkg.title}</h3>
              <ul className="mt-2.5 mb-3.5 list-disc pl-[18px] text-[14.5px] text-grey-700">
                {pkg.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
              <p className="border-t border-border-soft pt-3.5">
                <b className="text-2xl font-extrabold tabular">
                  {formatMoney(pkg.pricePaise)} <small className="text-sm font-semibold text-grey-500">+ GST</small>
                </b>
              </p>
            </div>
          </Reveal>
          <Reveal className="grid content-center gap-3">
            <ul className="grid gap-3">
              {SERVICES.map((s) => (
                <li
                  key={s.title}
                  className="flex items-center gap-4 rounded-tile border border-border-soft bg-surface px-5 py-[18px]"
                >
                  <span className="grid size-12 flex-none place-items-center rounded-[12px] bg-grey-50 text-grey-900">
                    <Icon name={s.icon} className="size-[22px]" />
                  </span>
                  <span className="min-w-0">
                    <b className="block text-base">{s.title}</b>
                    <small className="text-sm text-grey-600">{s.text}</small>
                  </span>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
