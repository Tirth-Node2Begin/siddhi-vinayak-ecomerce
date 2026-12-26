import { getViewer } from "@/server/auth/viewer";
import { getRelatedProducts } from "@/server/services/catalog.service";
import { ProductCard } from "@/components/store/product-card";

/** "More from this category" — priced for the viewer, so rendered per request. */
export async function RelatedProducts({ slug, categoryName }: { slug: string; categoryName: string }) {
  const viewer = await getViewer();
  const items = await getRelatedProducts(slug, viewer, 4);
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="related-title" className="border-t border-border-soft py-14 md:py-20">
      <div className="page-wrap">
        <p className="eyebrow mb-2.5 text-red-600">{categoryName}</p>
        <h2 id="related-title" className="mb-8 text-[26px] leading-[1.1] font-extrabold md:text-[32px]">
          More from this category
        </h2>
        <ul className="grid grid-cols-2 gap-[14px] md:gap-5 lg:grid-cols-4">
          {items.map((p) => (
            <li key={p.id} className="flex flex-col [&>article]:flex-1">
              <ProductCard product={p} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
