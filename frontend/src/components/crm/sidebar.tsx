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
// The red edge of the open entry is a border every entry has, so nothing shifts when another one opens
const ENTRY =
  "relative flex min-h-9 w-full cursor-pointer items-center gap-3 overflow-hidden rounded-md border-l-3 border-transparent pr-3 pl-2.25 text-sm whitespace-nowrap text-text-secondary transition hover:bg-bg-muted hover:text-text pointer-coarse:min-h-11 @max-[10rem]:min-h-11 @max-[10rem]:gap-4 @max-[10rem]:pl-2.75";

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
        // the narrow menu has a line from edge to edge where the full one has the name of the group
        <div
          key={group.label ?? "top"}
          className={cn(
            index > 0 &&
              "border-border @max-[10rem]:-mx-3 @max-[10rem]:mt-1 @max-[10rem]:border-t @max-[10rem]:px-3 @max-[10rem]:pt-3",
          )}
        >
          {group.label && (
            <p
              id={`${id}-${index}`}
              className="px-3 pt-4 pb-2 text-xs font-semibold tracking-[0.06em] text-text-muted uppercase @max-[10rem]:hidden"
            >
              {group.label}
            </p>
          )}
          <ul aria-labelledby={group.label && `${id}-${index}`} className="flex flex-col gap-0.5 @max-[10rem]:gap-1">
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
                      className={cn(ENTRY, open && "border-danger bg-bg-muted font-semibold text-text")}
                    >
                      <entry.icon aria-hidden className={cn("size-5 shrink-0", open && "text-danger")} />
                      {entry.label}
                      {count > 0 && (
                        <span className="ml-auto min-w-5 rounded-sm bg-danger px-1 text-center text-xs/5 font-semibold text-bg @max-[10rem]:absolute @max-[10rem]:top-0 @max-[10rem]:right-0 @max-[10rem]:min-w-4 @max-[10rem]:text-xs/4">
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
      <Link href="/crm/login/" className={ENTRY}>
        <LogOut aria-hidden className="size-5 shrink-0" />
        Log out
      </Link>
    </Tooltip>
  );
}

/** The charcoal column from 768 px, in both themes. Its width comes from the styles alone, so it is right before React starts. */
export function Sidebar() {
  const narrow = useSyncExternalStore(subscribe, isNarrow, () => false);
  const Icon = narrow ? PanelLeftOpen : PanelLeftClose;
  return (
    <div className="inverse sticky top-0 hidden h-dvh w-18 shrink-0 flex-col overflow-hidden bg-bg-inverse transition-[width] duration-240 md:flex xl:w-62 xl:in-[.menu-narrow]:w-18">
      <Link
        href="/crm/"
        aria-label="Siddhi Vinayak Power Solutions, dashboard"
        className="mx-4.5 mt-4.5 mb-4 shrink-0 xl:mx-5 xl:in-[.menu-narrow]:mx-4.5 overflow-hidden rounded-md"
      >
        <Logo />
      </Link>
      {/* a visible scrollbar takes its room from the icons of the narrow menu */}
      <div className="min-h-0 flex-1 [scrollbar-width:none] overflow-x-hidden overflow-y-auto py-1 px-3 xl:px-4 xl:in-[.menu-narrow]:px-3 transition-[padding] duration-240">
        <MainMenu narrow={narrow} />
      </div>
      <div className="@container border-t border-border py-3 px-3 xl:px-4 xl:in-[.menu-narrow]:px-3 transition-[padding] duration-240">
        <Tooltip label={narrow ? "Expand menu" : ""} side="right">
          <button type="button" onClick={minimizeMenu} className={cn(ENTRY, "hidden xl:flex")}>
            <Icon aria-hidden className="size-5 shrink-0" />
            {narrow ? "Expand menu" : "Collapse menu"}
          </button>
        </Tooltip>
        <LogOutLink narrow={narrow} />
      </div>
    </div>
  );
}
