"use client";

import Link from "next/link";
import { DropdownMenu } from "radix-ui";
import { BriefcaseBusiness, ChevronDown, LifeBuoy, PackageSearch, ShoppingBag, UserRound } from "lucide-react";

import { cn } from "@/lib/cn";
import { useCart } from "@/hooks/use-cart";
import { Button } from "@/components/store/ui/button";

const itemClass =
  "flex min-h-11 cursor-pointer items-center gap-3 rounded-control px-3 text-[15px] font-medium text-grey-800 outline-none select-none data-[highlighted]:bg-grey-50 data-[highlighted]:text-grey-900";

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
        className="group/profile flex h-12 items-center gap-2.5 rounded-full py-1 pr-3 pl-1 text-[15px] font-semibold text-grey-900 shadow-[inset_0_0_0_1px_var(--color-border)] transition-[background-color,box-shadow] duration-200 outline-none hover:bg-grey-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus data-[state=open]:bg-grey-50 data-[state=open]:shadow-[inset_0_0_0_1px_var(--color-grey-300)]"
      >
        <span className="relative grid size-10 place-items-center rounded-full bg-grey-900 text-white">
          <UserRound className="size-5" strokeWidth={1.75} aria-hidden />
          {count > 0 && (
            <span
              key={addedTick}
              aria-hidden
              className={cn(
                "absolute -top-1 -right-1 box-border h-5 min-w-5 rounded-full border-2 border-white bg-red-600 px-[5px] text-center text-[11px] leading-4 font-bold text-white tabular",
                addedTick > 0 && "animate-bump",
              )}
            >
              {count > 99 ? "99+" : count}
            </span>
          )}
        </span>
        <span className="max-sm:sr-only">Account</span>
        <ChevronDown
          className="size-4 text-grey-500 transition-transform duration-300 ease-brand group-data-[state=open]/profile:rotate-180 max-sm:hidden"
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
          className="z-[60] max-h-[var(--radix-dropdown-menu-content-available-height)] w-[320px] max-w-[calc(100vw-32px)] overflow-y-auto overscroll-contain rounded-card border border-border bg-white p-2 shadow-float data-[state=open]:animate-menu-in"
        >
          <div className="px-3 pt-3 pb-4">
            <p className="text-[17px] font-bold text-grey-900">Welcome</p>
            <p className="mt-0.5 text-sm text-grey-600">Log in to track orders and see your prices.</p>
            <div className="mt-3.5 grid grid-cols-2 gap-2">
              <DropdownMenu.Item asChild>
                <Button asChild variant="dark" size="sm" className="outline-none data-[highlighted]:bg-grey-800">
                  <Link href="/login">Log in</Link>
                </Button>
              </DropdownMenu.Item>
              <DropdownMenu.Item asChild>
                <Button asChild variant="secondary" size="sm" className="outline-none data-[highlighted]:bg-grey-50">
                  <Link href="/signup">Create account</Link>
                </Button>
              </DropdownMenu.Item>
            </div>
          </div>

          <DropdownMenu.Separator className="mx-1 my-1 h-px bg-border-soft" />

          <DropdownMenu.Item
            className={itemClass}
            onSelect={() => {
              // Let the menu close and hand focus back to its trigger first, so
              // the cart drawer returns focus there when it closes.
              requestAnimationFrame(() => setDrawerOpen(true));
            }}
          >
            <ShoppingBag className="size-5 text-grey-600" strokeWidth={1.75} aria-hidden />
            Cart
            <span
              className={cn(
                "ml-auto rounded-full px-2 py-0.5 text-xs font-bold tabular",
                count > 0 ? "bg-red-600 text-white" : "bg-grey-100 text-grey-600",
              )}
            >
              {count}
            </span>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={itemClass}>
            <Link href="/account/orders">
              <PackageSearch className="size-5 text-grey-600" strokeWidth={1.75} aria-hidden />
              Track your order
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={itemClass}>
            <Link href="/signup/retailer">
              <BriefcaseBusiness className="size-5 text-grey-600" strokeWidth={1.75} aria-hidden />
              <span className="flex flex-col leading-tight">
                Get trade prices
                <small className="text-[12.5px] font-normal text-grey-500">For shops and contractors</small>
              </span>
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild className={itemClass}>
            <Link href="/contact">
              <LifeBuoy className="size-5 text-grey-600" strokeWidth={1.75} aria-hidden />
              Help &amp; contact
            </Link>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
