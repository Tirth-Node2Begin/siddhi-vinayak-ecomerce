"use client";

import { LogOut, Pencil } from "lucide-react";
import * as m from "motion/react-m";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { logout } from "@/lib/actions";
import { type Status, stepOf, STEPS } from "@/lib/order-status";
import { orderPage } from "@/lib/orders";

import { TABS, useTabCounts } from "./account-nav";
import { StatusBadge } from "./account-parts";
import { Avatar } from "./avatar";

/** `order` is the newest one still on its way, `active` how many there are. */
export type MenuUser = { name: string; email: string; photo: string; active: number; order?: { number: string; status: Status } };

/** Opens under the profile button in the navbar. */
export function AccountMenu({ user, close }: { user: MenuUser; close: () => void }) {
  const path = usePathname();
  const counts = useTabCounts(user.active);

  return (
    // The top padding keeps the pointer inside the menu while it crosses the gap.
    <div id="account-menu" className="absolute top-full right-0 z-10 pt-[18px]">
      <m.div
        data-lenis-prevent
        initial={{ opacity: 0, y: -8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.22, ease: [0.2, 0, 0, 1] }}
        className="no-scrollbar max-h-[calc(100svh-7rem)] w-[320px] origin-top-right overflow-y-auto rounded-band border border-line bg-card p-2 shadow-pop"
      >
        <div className="rounded-card bg-panel p-4">
          <div className="flex items-center gap-3">
            <Avatar name={user.name} photo={user.photo} className="size-12 text-base" />
            <div className="min-w-0">
              <p className="truncate font-bold tracking-tight">{user.name}</p>
              <p className="truncate text-sm text-ink-2">{user.email}</p>
            </div>
          </div>
          <Link href="/account?edit=1" onClick={close} className="pill mt-4 w-full">
            <Pencil size={15} strokeWidth={2} />
            Edit profile
          </Link>
        </div>

        {user.order && (
          <Link href={orderPage(user.order.number)} onClick={close} className="mt-2 block rounded-card border border-line p-4 transition-colors hover:bg-raised">
            <span className="flex items-center justify-between gap-3">
              <span className="font-semibold">{user.order.number}</span>
              <StatusBadge status={user.order.status} />
            </span>
            <span aria-hidden className="mt-3 grid grid-cols-5 gap-1">
              {STEPS.map((s, i) => (
                <span key={s.id} className={`h-1 rounded-full ${i <= stepOf(user.order!.status) ? "bg-red-600" : "bg-line"}`} />
              ))}
            </span>
          </Link>
        )}

        <ul className="mt-2">
          {TABS.map(({ href, label, icon: Icon }) => (
            <li key={href}>
              <Link href={href} onClick={close} aria-current={path === href ? "page" : undefined} className={`flex min-h-11 items-center gap-3 rounded-[14px] px-4 text-[15px] font-medium transition-colors hover:bg-raised ${path === href ? "bg-raised text-red-700" : "text-ink-2"}`}>
                <Icon size={18} strokeWidth={1.75} />
                {label}
                {counts[href] ? <span className="ml-auto grid h-6 min-w-6 place-items-center rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{counts[href]}</span> : null}
              </Link>
            </li>
          ))}
        </ul>
        <form action={logout} className="mt-2 border-t border-line pt-2">
          <button type="submit" className="flex min-h-11 w-full items-center gap-3 rounded-[14px] px-4 text-[15px] font-medium text-ink-2 transition-colors hover:bg-raised hover:text-ink">
            <LogOut size={18} strokeWidth={1.75} />
            Log out
          </button>
        </form>
      </m.div>
    </div>
  );
}
