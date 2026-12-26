"use client";

import { LogOut, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useSyncExternalStore } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip } from "@/components/ui/tooltip";
import { useDashboard } from "@/hooks/use-dashboard";
import { useMe } from "@/hooks/use-permissions";
import { cn } from "@/lib/cn";
import { Logo } from "./logo";
import { isOpen, menuFor, minimizeMenu, NARROW_CLASS } from "./menu";

// The name stays in one line and the narrow menu cuts it off, so the icons don't move and screen readers still get it
const ENTRY =
  "relative flex min-h-10 w-full cursor-pointer items-center gap-3 overflow-hidden rounded-control px-3 text-[15px]/5 whitespace-nowrap transition pointer-coarse:min-h-11";

const FULL_WIDTH = "(min-width: 80rem)";

function subscribe(changed: () => void) {
  const fullWidth = matchMedia(FULL_WIDTH);
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  fullWidth.addEventListener("change", changed);
  return () => {
    observer.disconnect();
    fullWidth.removeEventListener("change", changed);
  };
}

const isNarrow = () => !matchMedia(FULL_WIDTH).matches || document.documentElement.classList.contains(NARROW_CLASS);

/** The entries this person may use. `narrow` adds the names as tooltips. */
export function MainMenu({ narrow = false, onChoose }: { narrow?: boolean; onChoose?: () => void }) {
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
      {menuFor(me.permissions).map((group, index) => (
        // the narrow menu has a line where the full one has the name of the group
        <div
          key={group.label ?? "top"}
          className={cn(index > 0 && "border-border @max-[10rem]:mt-2 @max-[10rem]:border-t @max-[10rem]:pt-2")}
        >
          {group.label && (
            <p
              id={`${id}-${index}`}
              className="px-3 pt-3 pb-1 text-xs font-semibold tracking-[0.06em] text-text-secondary uppercase @max-[10rem]:hidden"
            >
              {group.label}
            </p>
          )}
          <ul aria-labelledby={group.label && `${id}-${index}`}>
            {group.entries.map((entry) => {
              const open = isOpen(entry, pathname);
              const [count, words] = waiting[entry.href] ?? [0];
              return (
                <li key={entry.href}>
                  <Tooltip label={narrow ? entry.label : ""} side="right">
                    <Link
                      href={entry.href}
                      onClick={onChoose}
                      aria-current={open ? "page" : undefined}
                      className={cn(ENTRY, open ? "bg-crm-action font-semibold text-bg" : "hover:bg-bg-muted")}
                    >
                      <entry.icon aria-hidden className="size-5 shrink-0" />
                      {entry.label}
                      {count > 0 && (
                        <span className="ml-auto min-w-5 rounded-badge bg-warning-bg px-1.5 text-center text-xs/5 font-semibold text-warning @max-[10rem]:absolute @max-[10rem]:top-0 @max-[10rem]:right-0">
                          {count}
                          <span className="sr-only"> {words}</span>
                        </span>
                      )}
                    </Link>
                  </Tooltip>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function LogOutLink({ narrow = false }: { narrow?: boolean }) {
  return (
    <Tooltip label={narrow ? "Log out" : ""} side="right">
      <Link href="/crm/login/" className={cn(ENTRY, "hover:bg-bg-muted")}>
        <LogOut aria-hidden className="size-5 shrink-0" />
        Log out
      </Link>
    </Tooltip>
  );
}

/** The floating card from 768 px. Its width comes from the styles alone, so it is right before React starts. */
export function Sidebar() {
  const narrow = useSyncExternalStore(subscribe, isNarrow, () => false);
  const Icon = narrow ? PanelLeftOpen : PanelLeftClose;
  return (
    <div className="sticky top-4 my-4 ml-4 hidden h-[calc(100dvh-2rem)] w-19 shrink-0 flex-col overflow-hidden rounded-card border border-border bg-bg transition-[width] duration-240 md:flex xl:w-62 xl:in-[.menu-narrow]:w-19">
      <Link
        href="/crm/"
        aria-label="Siddhi Vinayak Power Solutions, dashboard"
        className="mx-4.75 mt-4 mb-2 shrink-0 overflow-hidden rounded-field"
      >
        <Logo />
      </Link>
      {/* a visible scrollbar takes its room from the icons of the narrow menu */}
      <div className="min-h-0 flex-1 [scrollbar-width:none] overflow-x-hidden overflow-y-auto px-3.75 py-1">
        <MainMenu narrow={narrow} />
      </div>
      <div className="border-t border-border px-3.75 py-3">
        <Tooltip label={narrow ? "Show the full menu" : ""} side="right">
          <button type="button" onClick={minimizeMenu} className={cn(ENTRY, "hidden hover:bg-bg-muted xl:flex")}>
            <Icon aria-hidden className="size-5 shrink-0" />
            {narrow ? "Show the full menu" : "Minimize"}
          </button>
        </Tooltip>
        <LogOutLink narrow={narrow} />
      </div>
    </div>
  );
}
