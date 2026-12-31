"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { Sheet, SheetClose, SheetContent, SheetTrigger } from "@/components/store/ui/sheet";
import { NewTag } from "@/components/store/header/main-nav";
import { PAGE_LINKS } from "@/components/store/header/nav-links";
import type { CategoryNode } from "@/shared/types/catalog";

/**
 * Full menu for phones and tablets: every category, then the pages.
 * Opened from the header menu button and from the bottom bar.
 */
const HIDE_TRIGGER_AT = {
  lg: "(min-width: 73.75rem)", // header menu button hides at 1180px
  md: "(min-width: 60rem)", // bottom bar hides at 960px
} as const;

export function SiteMenuSheet({
  trigger,
  categories,
  triggerHiddenFrom,
}: {
  trigger: React.ReactNode;
  categories: CategoryNode[];
  /** Breakpoint where the trigger disappears; the sheet closes there too. */
  triggerHiddenFrom: keyof typeof HIDE_TRIGGER_AT;
}) {
  const [open, setOpen] = useState(false);
  const closedByResize = useRef(false);

  // If the window grows past the breakpoint, the trigger is hidden: close the
  // sheet and send focus to the page instead of losing it.
  useEffect(() => {
    if (!open) return;
    const mq = window.matchMedia(HIDE_TRIGGER_AT[triggerHiddenFrom]);
    const onChange = () => {
      if (mq.matches) {
        closedByResize.current = true;
        setOpen(false);
      }
    };
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [open, triggerHiddenFrom]);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent
        side="top"
        dark
        title="Menu"
        onCloseAutoFocus={(e) => {
          if (!closedByResize.current) return;
          closedByResize.current = false;
          e.preventDefault();
          document.getElementById("main")?.focus({ preventScroll: true });
        }}
      >
        <div className="flex-1 overflow-y-auto px-5 py-4" data-lenis-prevent>
          <p className="eyebrow mb-3 text-xs text-grey-400">Products</p>
          <ul className="grid gap-5 sm:grid-cols-2 md:grid-cols-3">
            {categories.map((cat) => (
              <li key={cat.slug}>
                <SheetClose asChild>
                  <Link
                    href={`/category/${cat.slug}`}
                    className="flex min-h-11 items-center justify-between text-[17px] font-bold text-white"
                  >
                    {cat.name}
                    <ChevronRight className="size-5 text-grey-400" strokeWidth={1.75} aria-hidden />
                  </Link>
                </SheetClose>
                <ul className="grid">
                  {cat.children.map((child) => (
                    <li key={child.slug}>
                      <SheetClose asChild>
                        <Link
                          href={`/category/${child.slug}`}
                          className="flex min-h-11 items-center text-[15px] text-grey-300 hover:text-white"
                        >
                          {child.name}
                        </Link>
                      </SheetClose>
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
          <ul className="mt-6 grid border-t border-white/10 pt-4">
            {PAGE_LINKS.map((page) => (
              <li key={page.href}>
                <SheetClose asChild>
                  <Link href={page.href} className="flex min-h-12 items-center gap-1.5 text-[16px] font-semibold text-white">
                    {page.label}
                    {"isNew" in page && page.isNew && <NewTag />}
                  </Link>
                </SheetClose>
              </li>
            ))}
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  );
}
