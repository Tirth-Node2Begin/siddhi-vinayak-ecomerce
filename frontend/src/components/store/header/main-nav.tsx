"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavigationMenu } from "radix-ui";
import { ChevronDown } from "lucide-react";

import { ArrowNudge } from "@/components/store/ui/button";
import { PAGE_LINKS } from "@/components/store/header/nav-links";
import type { CategoryNode } from "@/shared/types/catalog";

const linkClass =
  "flex h-[38px] items-center gap-1.5 rounded-full px-4 text-[14px] font-bold whitespace-nowrap text-grey-100 transition-colors duration-[420ms] ease-glide hover:bg-white/10 hover:text-white data-active:bg-white/10 data-active:text-white data-[state=open]:bg-white/10 data-[state=open]:text-white";

export function NewTag() {
  return <span className="ml-0.5 rounded-full bg-red-600 px-2 py-0.5 text-[10.5px] font-bold text-white">New</span>;
}

function ProductsPanel({ categories }: { categories: CategoryNode[] }) {
  return (
    <div>
      <ul className="grid grid-cols-5 gap-6 p-6">
        {categories.map((cat, i) => (
          <li key={cat.slug} className="min-w-0 animate-drop" style={{ animationDelay: `${40 + i * 50}ms` }}>
            <NavigationMenu.Link asChild>
              <Link href={`/category/${cat.slug}`} className="group/cat block rounded-tile">
                <span className="relative block aspect-[16/10] overflow-hidden rounded-tile bg-white/5">
                  {cat.image && (
                    <Image
                      src={cat.image.src}
                      alt=""
                      fill
                      sizes="230px"
                      className="object-cover transition-transform duration-700 ease-brand group-hover/cat:scale-105"
                      style={{ objectPosition: cat.image.position }}
                    />
                  )}
                </span>
                <span className="group/link mt-3 flex items-center gap-1.5 text-[15px] font-bold text-white">
                  {cat.name}
                  <ArrowNudge className="size-4 transition-transform duration-300 ease-brand group-hover/cat:translate-x-1" />
                </span>
                <span className="block text-[13px] text-grey-400">{cat.blurb}</span>
              </Link>
            </NavigationMenu.Link>
            <ul className="mt-2.5 grid border-t border-white/10 pt-2">
              {cat.children.map((child) => (
                <li key={child.slug}>
                  <NavigationMenu.Link asChild>
                    <Link
                      href={`/category/${child.slug}`}
                      className="group/child block py-1.5 text-[14px] text-grey-200 transition-colors hover:text-white"
                    >
                      {/* The rule under the label draws in from the left on hover. */}
                      <span className="bg-linear-to-r from-red-400 to-red-400 bg-[length:0%_1px] bg-left-bottom bg-no-repeat pb-0.5 transition-[background-size] duration-[420ms] ease-glide group-hover/child:bg-[length:100%_1px]">
                        {child.name}
                      </span>
                    </Link>
                  </NavigationMenu.Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-4 border-t border-white/10 bg-white/[0.03] px-6 py-4">
        <NavigationMenu.Link asChild>
          <Link href="/products" className="group/link inline-flex items-center gap-2 text-[15px] font-bold text-white">
            Browse all products
            <ArrowNudge className="size-[18px]" />
          </Link>
        </NavigationMenu.Link>
      </div>
    </div>
  );
}

/**
 * Desktop page links: a "Products" panel with every category (Radix
 * Navigation Menu: hover or click, Esc to close, arrow keys), then pages.
 */
export function MainNav({ categories }: { categories: CategoryNode[] }) {
  const pathname = usePathname();
  const inProducts = /^\/(products?|category|brand)(\/|$)/.test(pathname);

  return (
    <NavigationMenu.Root aria-label="Main" delayDuration={120} className="hidden lg:block">
      <NavigationMenu.List className="flex items-center gap-0.5 rounded-full border border-red-400/30 bg-grey-950/35 p-1 shadow-rail backdrop-blur-lg backdrop-saturate-125">
        <NavigationMenu.Item>
          <NavigationMenu.Trigger data-active={inProducts || undefined} className={`${linkClass} group/trigger`}>
            Products
            <ChevronDown
              className="size-4 transition-transform duration-300 ease-brand group-data-[state=open]/trigger:rotate-180"
              strokeWidth={1.75}
              aria-hidden
            />
          </NavigationMenu.Trigger>
          <NavigationMenu.Content className="absolute top-0 left-0 w-full">
            <ProductsPanel categories={categories} />
          </NavigationMenu.Content>
        </NavigationMenu.Item>
        {PAGE_LINKS.map((page) => (
          <NavigationMenu.Item key={page.href}>
            <NavigationMenu.Link asChild active={pathname === page.href}>
              <Link href={page.href} className={linkClass}>
                {page.label}
                {"isNew" in page && page.isNew && <NewTag />}
              </Link>
            </NavigationMenu.Link>
          </NavigationMenu.Item>
        ))}
      </NavigationMenu.List>
      {/* Radix wraps the list in a relatively positioned box, so the panel is
          rendered in a viewport that spans the header's full width instead. */}
      <div className="absolute inset-x-5 top-full z-50 md:inset-x-8">
        <NavigationMenu.Viewport className="relative mx-auto mt-px h-[var(--radix-navigation-menu-viewport-height)] w-full max-w-[1160px] overflow-hidden rounded-panel border border-white/15 bg-grey-900 shadow-panel transition-[height] duration-300 ease-brand data-[state=closed]:animate-overlay-out data-[state=open]:animate-drop" />
      </div>
    </NavigationMenu.Root>
  );
}
