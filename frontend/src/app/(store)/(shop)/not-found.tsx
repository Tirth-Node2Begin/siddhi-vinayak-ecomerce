import Link from "next/link";
import { Search } from "lucide-react";

import { Button } from "@/components/store/ui/button";
import { StoreShell } from "@/components/store/store-shell";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <StoreShell>
      <section className="page-wrap flex min-h-[56vh] flex-col items-start justify-center gap-5 py-20">
        <p className="eyebrow text-red-600">Error 404</p>
        <h1 className="max-w-[20ch] text-[34px] leading-[1.1] font-extrabold md:text-[44px]">We couldn&rsquo;t find that page.</h1>
        <p className="max-w-[52ch] text-[17px] text-grey-600">
          The link may be old, or this part of the store isn&rsquo;t open yet. Search for a product, or go back to the home page.
        </p>
        <div className="flex flex-wrap gap-3">
          <Button asChild variant="dark" size="lg">
            <Link href="/">Go to the home page</Link>
          </Button>
          <Button asChild variant="secondary" size="lg">
            <Link href="/#bestsellers">
              <Search strokeWidth={1.75} aria-hidden />
              See bestsellers
            </Link>
          </Button>
        </div>
      </section>
    </StoreShell>
  );
}
