import { Reveal } from "@/components/motion/reveal";
import { CategoryTile } from "@/components/store/home/category-tile";
import { SectionHeading } from "@/components/store/home/section-heading";
import type { CategoryNode } from "@/shared/types/catalog";

/** Shop-by-category grid: the first category is the large tile. */
export function CategoryBento({ categories }: { categories: CategoryNode[] }) {
  if (categories.length === 0) return null;

  return (
    <section aria-labelledby="cat-title" className="py-[60px] md:py-[84px]">
      <div className="page-wrap">
        <Reveal>
          <SectionHeading
            id="cat-title"
            eyebrow="Shop by category"
            title="Everything for your plant, in one place"
            more={{ href: "/products", label: "All products" }}
          />
        </Reveal>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-4 md:grid-rows-[300px_300px] md:gap-4">
          {categories.slice(0, 5).map((cat, i) => (
            // Each tile reveals itself on scroll; the delay staggers tiles that share a row.
            <CategoryTile key={cat.slug} category={cat} big={i === 0} delay={i === 0 ? 0 : i % 2 ? 0.12 : 0.24} />
          ))}
        </ul>
      </div>
    </section>
  );
}
