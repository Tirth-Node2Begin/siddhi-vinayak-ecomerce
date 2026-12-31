import { getViewer } from "@/server/auth/viewer";
import { getHomeBestsellers } from "@/server/services/catalog.service";
import { Bestsellers } from "@/components/store/home/bestsellers";

function Heading() {
  return (
    <div>
      <p className="eyebrow mb-2.5 text-red-400">Bestsellers</p>
      <h2 id="best-title" className="text-[28px] leading-[1.1] font-extrabold md:text-[clamp(28px,3vw,40px)]">
        What factories reorder most
      </h2>
      <p className="mt-2.5 max-w-[56ch] text-grey-600">
        Prices include GST. Approved retailers see their business price after logging in.
      </p>
    </div>
  );
}

/**
 * Prices depend on who is looking, so this part reads the viewer. It is
 * rendered inside <Suspense> on the home page; when sessions arrive and
 * getViewer() reads the cookie, the rest of the page stays static.
 */
export async function BestsellersSection() {
  const viewer = await getViewer();
  const products = await getHomeBestsellers(viewer);
  if (products.length === 0) return null;
  return <Bestsellers products={products} heading={<Heading />} />;
}

export function BestsellersSkeleton() {
  return (
    <div aria-hidden>
      <div className="mb-[34px] space-y-3">
        <div className="h-3 w-28 rounded bg-grey-200" />
        <div className="h-9 w-80 max-w-full rounded bg-grey-200" />
      </div>
      <ul className="grid grid-cols-2 gap-[14px] md:grid-cols-3 md:gap-5 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <li key={i} className="overflow-hidden rounded-card border border-border-soft bg-surface">
            <div className="aspect-square animate-pulse bg-grey-100" />
            <div className="space-y-3 p-4">
              <div className="h-3 w-20 rounded bg-grey-100" />
              <div className="h-4 w-4/5 rounded bg-grey-100" />
              <div className="h-6 w-24 rounded bg-grey-100" />
              <div className="h-[46px] rounded-control bg-grey-100" />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
