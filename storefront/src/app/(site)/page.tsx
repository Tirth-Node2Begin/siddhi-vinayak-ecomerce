import { Categories } from "@/components/categories";
import { Contact } from "@/components/contact";
import { Hero } from "@/components/hero";
import { ProductRail } from "@/components/product-rail";
import { Services } from "@/components/services";

/** The order is the owner's (AGENTS.md): one product, all products, categories, and only then about the company. */
export default function Home() {
  return (
    <>
      <Hero />
      <ProductRail />
      <Categories />
      <Services />
      <Contact />
    </>
  );
}
