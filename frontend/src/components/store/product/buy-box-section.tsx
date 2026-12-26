import { getViewer } from "@/server/auth/viewer";
import { getProductDetail } from "@/server/services/catalog.service";
import { BuyableBuyBox, QuoteBuyBox } from "@/components/store/product/buy-box";

/**
 * Prices depend on who is looking and the chosen variant comes from ?v=, so
 * this part is rendered per request inside <Suspense>.
 */
export async function BuyBoxSection({
  slug,
  searchParams,
}: {
  slug: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [sp, viewer] = await Promise.all([searchParams, getViewer()]);
  const product = await getProductDetail(slug, viewer);
  if (!product) return null;
  const sku = typeof sp.v === "string" && sp.v.length <= 64 ? sp.v : undefined;
  return product.kind === "QUOTE" ? (
    <QuoteBuyBox product={product} />
  ) : (
    // Keyed by the requested SKU: a navigation to ?v=B on the same product must
    // not keep option A selected from the previous render.
    <BuyableBuyBox key={`${product.id}:${sku ?? ""}`} product={product} initialSku={sku} />
  );
}

export function BuyBoxSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-hidden>
      <div className="h-10 w-40 rounded bg-grey-100" />
      <div className="flex gap-2">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-11 w-20 rounded-[7px] bg-grey-100" />
        ))}
      </div>
      <div className="h-[52px] rounded-control bg-grey-100" />
    </div>
  );
}
