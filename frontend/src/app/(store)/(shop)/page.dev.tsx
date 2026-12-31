import { Suspense } from "react";
import Image from "next/image";

import { getPublicSettings } from "@/server/services/settings.service";
import { getCategoryTree, getFeaturedBrands } from "@/server/services/catalog.service";
import { HERO_SLIDES } from "@/content/home";
import { Reveal } from "@/components/motion/reveal";
import { HeroSlider } from "@/components/store/home/hero-slider";
import { TrustRow } from "@/components/store/home/trust-row";
import { CategoryBento } from "@/components/store/home/category-bento";
import { BestsellersSection, BestsellersSkeleton } from "@/components/store/home/bestsellers-section";
import { BusinessBand } from "@/components/store/home/business-band";
import { BrandGrid } from "@/components/store/home/brand-grid";
import { ServicesSection } from "@/components/store/home/services-section";

export default async function HomePage() {
  const [{ company }, categories, brands] = await Promise.all([
    getPublicSettings(),
    getCategoryTree(),
    getFeaturedBrands(),
  ]);

  const a = company.address;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ElectricalContractor",
    name: company.legalName,
    slogan: company.tagline,
    telephone: company.phone,
    email: company.email,
    address: {
      "@type": "PostalAddress",
      streetAddress: `${a.line1}, ${a.line2}`,
      addressLocality: a.city,
      addressRegion: a.state,
      postalCode: a.pincode,
      addressCountry: "IN",
    },
    openingHours: "Mo-Su 00:00-23:59",
  };

  return (
    <>
      <script
        type="application/ld+json"
        // JSON-LD carries public company details only — never prices for a viewer.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <HeroSlider slides={HERO_SLIDES} />
      <TrustRow />
      <CategoryBento categories={categories} />
      <section id="bestsellers" aria-labelledby="best-title" className="relative isolate py-[60px] md:py-[84px]">
        {/* Quiet backdrop: strongest mid-section, faded to the page colour on every side. */}
        <div aria-hidden className="absolute inset-0 -z-10 overflow-hidden mask-x-from-80% mask-y-from-70% opacity-70">
          <Image src="/images/sample/highbay-ceiling.jpg" alt="" fill sizes="100vw" className="object-cover brightness-[2.2]" />
        </div>
        <div className="page-wrap">
          <Reveal>
            <Suspense fallback={<BestsellersSkeleton />}>
              <BestsellersSection />
            </Suspense>
          </Reveal>
        </div>
      </section>
      <div className="pt-[60px] md:pt-[84px]">
        <BusinessBand />
      </div>
      <BrandGrid brands={brands} />
      <ServicesSection />
    </>
  );
}
