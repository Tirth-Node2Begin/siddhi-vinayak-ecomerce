import { Categories } from "@/components/categories";
import { Contact } from "@/components/contact";
import { Intro } from "@/components/intro";
import { ProductRail } from "@/components/product-rail";
import { Services } from "@/components/services";

/** Products first: whoever opens the shop sees what it sells before anything about the company. */
export default function Home() {
  return (
    <>
      <Intro />
      <ProductRail />
      <Categories />
      <Services />
      <Contact />
    </>
  );
}
