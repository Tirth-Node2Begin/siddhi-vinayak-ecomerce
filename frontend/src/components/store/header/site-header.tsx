import { Menu } from "lucide-react";

import { Logo } from "@/components/store/logo";
import { MainNav } from "@/components/store/header/main-nav";
import { ProfileMenu } from "@/components/store/header/profile-menu";
import { SiteMenuSheet } from "@/components/store/header/site-menu-sheet";
import { StickyHeader } from "@/components/store/header/sticky-header";
import { TopStrip } from "@/components/store/header/top-strip";
import { formatPhone } from "@/lib/store-format";
import type { CategoryNode } from "@/shared/types/catalog";

type Props = { categories: CategoryNode[]; phone: string };

/**
 * Store header: one row — logo on the left, then the page links, and the
 * account menu on the right. A charcoal strip sits above it and the red
 * identity line below it.
 */
export function SiteHeader({ categories, phone }: Props) {
  const phoneDisplay = formatPhone(phone);
  return (
    <>
      <a
        href="#main"
        className="sr-only z-[80] rounded-control bg-grey-900 px-4 py-3 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <TopStrip phoneDisplay={phoneDisplay} />
      <StickyHeader>
        <div className="page-wrap relative flex h-[68px] items-center gap-6 transition-[height] duration-300 ease-brand md:h-[78px] md:group-data-[stuck=true]/hdr:h-[66px] lg:gap-10">
          <Logo />
          <MainNav categories={categories} />
          <div className="ml-auto flex items-center gap-2">
            <SiteMenuSheet
              categories={categories}
              triggerHiddenFrom="lg"
              trigger={
                <button
                  type="button"
                  aria-label="Open menu"
                  className="grid size-12 place-items-center rounded-full text-grey-900 transition-colors hover:bg-grey-50 lg:hidden"
                >
                  <Menu className="size-6" strokeWidth={1.75} aria-hidden />
                </button>
              }
            />
            <ProfileMenu />
          </div>
        </div>
        <div aria-hidden className="h-[3px] bg-red-600" />
      </StickyHeader>
    </>
  );
}
