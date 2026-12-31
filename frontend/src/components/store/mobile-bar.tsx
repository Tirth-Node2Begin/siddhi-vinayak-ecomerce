"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BriefcaseBusiness, House, LayoutGrid, UserRound } from "lucide-react";

import { cn } from "@/lib/cn";
import { CartButton } from "@/components/store/header/cart-button";
import { SiteMenuSheet } from "@/components/store/header/site-menu-sheet";
import type { CategoryNode } from "@/shared/types/catalog";

const itemClass = "relative flex flex-col items-center justify-center gap-[3px] text-[11px] font-semibold text-grey-600";

/** App-style bottom bar on phones and small tablets (below 960px). */
export function MobileBar({ categories }: { categories: CategoryNode[] }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  return (
    <nav
      aria-label="Quick links"
      className="fixed inset-x-0 bottom-0 z-[55] grid h-16 grid-cols-5 border-t border-border bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <Link href="/" className={cn(itemClass, isActive("/") && "text-red-400")} aria-current={isActive("/") ? "page" : undefined}>
        <House className="size-[22px]" strokeWidth={1.75} aria-hidden />
        Home
      </Link>
      <SiteMenuSheet
        categories={categories}
        triggerHiddenFrom="md"
        trigger={
          <button type="button" className={itemClass}>
            <LayoutGrid className="size-[22px]" strokeWidth={1.75} aria-hidden />
            Categories
          </button>
        }
      />
      <Link href="/signup/retailer" className={cn(itemClass, isActive("/signup") && "text-red-400")}>
        <BriefcaseBusiness className="size-[22px]" strokeWidth={1.75} aria-hidden />
        Business
      </Link>
      <CartButton />
      <Link href="/login" className={cn(itemClass, isActive("/login") && "text-red-400")}>
        <UserRound className="size-[22px]" strokeWidth={1.75} aria-hidden />
        Account
      </Link>
    </nav>
  );
}
