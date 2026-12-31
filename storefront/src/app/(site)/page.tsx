import { About } from "@/components/about";
import { Brands } from "@/components/brands";
import { Categories } from "@/components/categories";
import { Contact } from "@/components/contact";
import { Hero } from "@/components/hero";
import { PowerLine } from "@/components/power-line";
import { ProductRail } from "@/components/product-rail";
import { ScrollStatement } from "@/components/scroll-statement";

export default function Home() {
  return (
    <>
      <Hero />
      <ScrollStatement />
      <Categories />
      <ProductRail />
      <PowerLine />
      <About />
      <Brands />
      <Contact />
    </>
  );
}
