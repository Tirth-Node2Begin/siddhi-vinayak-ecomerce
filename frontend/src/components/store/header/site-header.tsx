import { Menu } from "lucide-react";

import { Logo } from "@/components/store/logo";
import { MainNav } from "@/components/store/header/main-nav";
import { ProfileMenu } from "@/components/store/header/profile-menu";
import { SiteMenuSheet } from "@/components/store/header/site-menu-sheet";
import { StickyHeader } from "@/components/store/header/sticky-header";
import type { CategoryNode } from "@/shared/types/catalog";

/**
 * Store header: one row — logo on the left, the page links in a glass rail in
 * the centre, and the account menu on the right.
 */
export function SiteHeader({ categories }: { categories: CategoryNode[] }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only z-[80] rounded-control bg-grey-900 px-4 py-3 font-semibold text-white focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <StickyHeader>
        <div className="page-wrap relative grid h-full grid-cols-[minmax(0,1fr)_auto] items-center gap-4 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
          <Logo inverse className="justify-self-start" />
          <MainNav categories={categories} />
          <div className="flex items-center gap-2 justify-self-end">
            <SiteMenuSheet
              categories={categories}
              triggerHiddenFrom="lg"
              trigger={
                <button
                  type="button"
                  aria-label="Open menu"
                  className="grid size-11 place-items-center rounded-full bg-grey-950/35 text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)] backdrop-blur-lg transition-colors hover:bg-white/10 lg:hidden"
                >
                  <Menu className="size-6" strokeWidth={1.75} aria-hidden />
                </button>
              }
            />
            <ProfileMenu />
          </div>
        </div>
      </StickyHeader>
    </>
  );
}
