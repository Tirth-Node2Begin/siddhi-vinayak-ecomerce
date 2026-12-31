"use client";

import { LogOut, Pin, PinOff } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useSyncExternalStore } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboard } from "@/hooks/use-dashboard";
import { useMe } from "@/hooks/use-permissions";
import { cn } from "@/lib/cn";
import { Logo } from "./logo";
import { isOpen, menuFor, PINNED_CLASS, pinMenu } from "./menu";

// The closed rail is as wide as the icon with its padding, so the icons don't move when it opens and screen readers always get the names
const ENTRY =
  "relative flex min-h-10 w-full cursor-pointer items-center gap-4 overflow-hidden rounded-field px-4 text-sm whitespace-nowrap text-text transition-colors hover:bg-bg-muted pointer-coarse:min-h-11";

/** For the words of the menu: they fade out while the rail is closed. */
const WORDS = "transition-opacity duration-180 @max-[10rem]:opacity-0";

function subscribe(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
}

const isPinned = () => document.documentElement.classList.contains(PINNED_CLASS);

/** In a low window the menu scrolls, and the open entry could be below the edge. jsdom has no scrollIntoView. */
const showEntry = (link: HTMLAnchorElement | null) => link?.scrollIntoView?.({ block: "nearest" });

/** The entries this person may use. */
export function MainMenu({ onChoose }: { onChoose?: () => void }) {
  const id = useId();
  const pathname = usePathname();
  const { data: me } = useMe();
  const { data: now } = useDashboard();
  const waiting: Record<string, [number, string] | undefined> = {
    "/crm/orders/": now?.newOrders && [now.newOrders.toConfirm, "to confirm"],
    "/crm/retailers/": now?.retailersWaiting && [now.retailersWaiting.count, "waiting"],
  };

  if (!me) {
    return (
      <div className="flex flex-col gap-5 px-3 py-2.5">
        {Array.from({ length: 10 }, (_, index) => (
          <Skeleton key={index} className="h-5 w-full max-w-36" />
        ))}
      </div>
    );
  }
  return (
    <nav aria-label="Main menu" className="@container">
      {menuFor(me.mustChangePassword ? [] : me.permissions).map((group, index) => (
        <div key={group.label ?? "top"}>
          {group.label && (
            <div className="relative mt-2 flex h-8 items-center px-4">
              <p
                id={`${id}-${index}`}
                className={cn(
                  "text-xs font-semibold tracking-[0.06em] whitespace-nowrap text-text-muted uppercase",
                  WORDS,
                )}
              >
                {group.label}
              </p>
              {/* the closed rail has a short dash where the open one has the name of the group */}
              <span
                aria-hidden
                className="absolute left-3.5 h-0.5 w-6 rounded-full bg-border opacity-0 transition-opacity duration-180 @max-[10rem]:opacity-100"
              />
            </div>
          )}
          <ul aria-labelledby={group.label && `${id}-${index}`} className="flex flex-col gap-0.5">
            {group.entries.map((entry) => {
              const open = isOpen(entry, pathname);
              const [count, words] = waiting[entry.href] ?? [0];
              return (
                <li key={entry.href}>
                  <Link
                    ref={open ? showEntry : undefined}
                    href={entry.href}
                    onClick={onChoose}
                    aria-current={open ? "page" : undefined}
                    className={cn(ENTRY, open && "bg-focus-inverse font-semibold text-action hover:bg-focus-inverse")}
                  >
                    <entry.icon aria-hidden className="size-5 shrink-0" />
                    <span className={WORDS}>{entry.label}</span>
                    {count > 0 && (
                      <span className="ml-auto min-w-5 rounded-full bg-danger px-1 text-center text-xs/5 font-semibold text-bg @max-[10rem]:absolute @max-[10rem]:top-0.5 @max-[10rem]:right-1.5 @max-[10rem]:min-w-4 @max-[10rem]:text-xs/4">
                        {count}
                        <span className="sr-only"> {words}</span>
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function LogOutLink() {
  return (
    <Link href="/crm/login/?logout=1" className={ENTRY}>
      <LogOut aria-hidden className="size-5 shrink-0" />
      <span className={WORDS}>Log out</span>
    </Link>
  );
}

/**
 * The charcoal rail from 1024 px, in both themes. It opens while the mouse or the keyboard is in it, or for good when it is pinned,
 * and the page makes room. The width comes from the styles alone, so it is right before React starts.
 */
export function Sidebar() {
  const pinned = useSyncExternalStore(subscribe, isPinned, () => false);
  const Icon = pinned ? PinOff : Pin;
  return (
    // the delays keep it from opening when the mouse only crosses it, and from closing when it slips out
    <div className="sticky top-0 hidden h-dvh w-24 shrink-0 py-3 pl-3 transition-[width] delay-160 duration-240 hover:w-67 hover:delay-90 has-focus-visible:w-67 has-focus-visible:delay-0 lg:block in-[.menu-pinned]:w-67">
      <div className="inverse flex h-full flex-col overflow-hidden rounded-[20px] bg-bg-inverse">
        <Link
          href="/crm/"
          aria-label="Siddhi Vinayak Power Solutions, dashboard"
          className="@container mx-4 my-4 shrink-0 overflow-hidden rounded-field"
        >
          <Logo large />
        </Link>
        {/* a visible scrollbar takes its room from the icons of the closed rail */}
        <div className="min-h-0 flex-1 [scrollbar-width:none] overflow-x-hidden overflow-y-auto px-4 py-1">
          <MainMenu />
        </div>
        <div className="@container mx-4 border-t border-border py-3">
          <LogOutLink />
          <button type="button" onClick={pinMenu} className={ENTRY}>
            <Icon aria-hidden className="size-5 shrink-0" />
            <span className={WORDS}>{pinned ? "Unpin menu" : "Keep menu open"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
