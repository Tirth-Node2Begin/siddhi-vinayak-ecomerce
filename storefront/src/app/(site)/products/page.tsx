import type { Metadata } from "next";
import { Suspense } from "react";

import { CardsToCome } from "@/components/cards-to-come";
import { Catalogue } from "@/components/catalogue";

export const metadata: Metadata = {
  title: "Products",
  description: "Lighting, wires and cables, electrical panels, fans and industrial air coolers, with their main specs.",
};

export default function ProductsPage() {
  return (
    <div className="wrap pt-32 pb-16 min-[960px]:pt-44 min-[960px]:pb-24">
      <h1 className="mx-auto mb-10 max-w-[18ch] text-center text-[clamp(2.25rem,1.4rem+3.6vw,4.5rem)] leading-[1.02] font-bold tracking-[-0.045em] text-balance min-[960px]:mb-14">
        Everything we supply, from wire to panel
      </h1>
      {/* The filters are in the address, which a built page doesn't know. */}
      <Suspense fallback={<CardsToCome className="lg:grid-cols-4" />}>
        <Catalogue />
      </Suspense>
    </div>
  );
}
