"use client";

import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { BriefcaseBusiness, ChevronDown, LifeBuoy, PackageSearch, ShoppingBag, UserRound } from "lucide-react";

import { cn } from "@/lib/cn";
import { useCart } from "@/hooks/use-cart";
import { Button } from "@/components/store/ui/button";

const itemClass =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-full px-4 text-[15px] font-medium text-grey-100 outline-none select-none data-[highlighted]:bg-white/10 data-[highlighted]:text-white";

/**
 * Account menu on the right of the header. Store accounts aren't built yet,
 * so it shows the visitor version: log in / create account, cart, order
 * tracking, trade prices and help. The cart count sits on the avatar.
 */
export function ProfileMenu() {
  const { count, addedTick, setDrawerOpen } = useCart();
  const cartLabel = count === 0 ? "empty" : `${count} ${count === 1 ? "item" : "items"}`;

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={`Account menu. Cart ${cartLabel}`}
        className="group/profile flex h-[46px] items-center gap-2.5 rounded-full py-1 pr-1 pl-1 sm:pr-3 text-[15px] font-bold text-white bg-grey-950/35 shadow-[inset_0_0_0_1px_rgb(255_255_255/0.16)] backdrop-blur-lg transition-colors duration-[420ms] ease-glide outline-none hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white data-[state=open]:bg-white/10"
      >
        <span className="relative grid size-[38px] place-items-center rounded-full bg-red-600 text-white">
          <UserRound className="size-5" strokeWidth={1.75} aria-hidden />
          {count > 0 && (
            <span
              key={addedTick}
              aria-hidden
              className={cn(
                "absolute -top-1 -right-1 box-border h-5 min-w-5 rounded-full border-2 border-grey-950 bg-white px-[5px] text-center text-[11px] leading-4 font-bold text-grey-900 tabular",
                addedTick > 0 && "animate-bump",
              )}
            >
              {count > 99 ? "99+" : count}
            </span>
          )}
        </span>
        <span className="max-sm:sr-only">Account</span>
        <ChevronDown
          className="size-4 text-grey-300 transition-transform duration-300 ease-brand group-data-[state=open]/profile:rotate-180 max-sm:hidden"
          strokeWidth={1.75}
          aria-hidden
        />
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={10}
          collisionPadding={16}
          data-lenis-prevent
          className="on-dark z-[60] max-h-[var(--radix-dropdown-menu-content-available-height)] w-[320px] max-w-[calc(100vw-32px)] overflow-y-auto overscroll-contain rounded-panel border border-white/15 bg-grey-900 p-2 text-white shadow-panel data-[state=open]:animate-drop"
        >
          <div className="px-3 pt-3 pb-4">
            <p className="text-[17px] font-bold text-white">Welcome</p>
            <p className="mt-0.5 text-sm text-grey-300">Log in to track orders and see your prices.</p>
            <div className="mt-3.5 grid grid-cols-2 gap-2">
              <DropdownMenu.Item asChild>
                <Button asChild variant="white" size="sm" className="rounded-full outline-none data-[highlighted]:bg-grey-200">
                  <Link href="/login">Log in</Link>
                </Button>
              </DropdownMenu.Item>
              <DropdownMenu.Item asChild>
                <Button asChild variant="ghost-inverse" size="sm" className="rounded-full outline-none data-[highlighted]:bg-white/10">
                  <Link href="/signup">Create account</Link>
                </Button>
              </DropdownMenu.Item>
            </div>
          </div>

          <DropdownMenu.Separator className="mx-1 my-1 h-px bg-white/10" />

          <DropdownMenu.Item
            className={itemClass}
            onSelect={() => {
              // Let the menu close and hand focus back to its trigger first, so
              // the cart drawer returns focus there when it closes.
              requestAnimationFrame(() => setDrawerOpen(true));
            }}
          >
            <ShoppingBag className="size-5 text-grey-400" strokeWidth={1.75} aria-hidden />
            Cart
            <span
              className={cn(
                "ml-auto rounded-full px-2 py-0.5 text-xs font-bold tabular",
                count > 0 ? "bg-red-600 text-white" : "bg-white/10 text-grey-300",
              )}
            >
              {count}
            </span>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={itemClass}>
            <Link href="/account/orders">
              <PackageSearch className="size-5 text-grey-400" strokeWidth={1.75} aria-hidden />
              Track your order
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={itemClass}>
            <Link href="/signup/retailer">
              <BriefcaseBusiness className="size-5 text-grey-400" strokeWidth={1.75} aria-hidden />
              <span className="flex flex-col leading-tight">
                Get trade prices
                <small className="text-[12.5px] font-normal text-grey-400">For shops and contractors</small>
              </span>
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={itemClass}>
            <Link href="/contact">
              <LifeBuoy className="size-5 text-grey-400" strokeWidth={1.75} aria-hidden />
              Help &amp; contact
            </Link>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
