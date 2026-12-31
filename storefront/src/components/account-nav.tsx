"use client";

import { ArrowLeft, Heart, LifeBuoy, LockKeyhole, LogOut, MapPin, Package, UserRound } from "lucide-react";
import * as m from "motion/react-m";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { logout } from "@/lib/actions";
import { useStore } from "@/lib/cart";

/** `title` finishes the headline: "Your orders". Also used by the menu in the navbar. */
export const TABS = [
  { href: "/account", label: "Profile", title: "profile", icon: UserRound },
  { href: "/account/orders", label: "Orders", title: "orders", icon: Package },
  { href: "/account/saved", label: "Saved", title: "saved list", icon: Heart },
  { href: "/account/addresses", label: "Addresses", title: "addresses", icon: MapPin },
  { href: "/account/support", label: "Support", title: "support", icon: LifeBuoy },
  { href: "/account/security", label: "Security", title: "security", icon: LockKeyhole },
];
const isHere = (href: string, path: string) => (href === "/account" ? path === href : path.startsWith(href));

/** Orders on their way and saved products, by tab. */
export function useTabCounts(active: number): Record<string, number> {
  const { saved } = useStore();
  return { "/account/orders": active, "/account/saved": saved.length };
}

export function AccountHead({ orders }: { orders: number }) {
  const path = usePathname();
  const { saved, count } = useStore();
  const inOrder = path.startsWith("/account/orders/");
  const title = inOrder ? "order" : (TABS.find((t) => isHere(t.href, path)) ?? TABS[0]!).title;
  const back = inOrder ? { href: "/account/orders", label: "Orders" } : { href: "/account", label: "Your profile" };

  return (
    <header className="wrap pt-28 min-[960px]:pt-36">
      {path !== "/account" && (
        <Link href={back.href} className="pill group mb-6 pr-5 pl-4 text-ink-2 hover:text-ink">
          <ArrowLeft size={16} strokeWidth={2} className="transition-transform group-hover:-translate-x-0.5" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6 border-b border-line pb-7 min-[960px]:pb-10">
        <h1 className="text-[clamp(2.25rem,1.1rem+4.9vw,5rem)] leading-[0.95] font-extrabold tracking-[-0.045em] uppercase [word-spacing:0.06em]">
          Your{" "}
          <m.span key={title} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.45, ease: [0.2, 0, 0, 1] }} className="inline-block font-light">
            {title}
          </m.span>
        </h1>
        <dl className="flex gap-9">
          {[
            ["Orders", orders],
            ["In cart", count],
            ["Saved", saved.length],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="caps">{k}</dt>
              <dd className="mt-1 text-[28px] leading-none font-light tracking-tight">{String(v).padStart(2, "0")}</dd>
            </div>
          ))}
        </dl>
      </div>
    </header>
  );
}

/** A side list on desktop, a row that scrolls sideways on phones. */
export function AccountNav({ active }: { active: number }) {
  const path = usePathname();
  const list = useRef<HTMLUListElement>(null);
  const counts = useTabCounts(active);
  const savedCount = counts["/account/saved"];

  // Keeps the current tab in view on phones without moving the page. The saved count comes in late and widens the row.
  useEffect(() => {
    const el = list.current!;
    const tab = el.querySelector<HTMLElement>("[aria-current]");
    if (tab) el.scrollTo({ left: tab.offsetLeft - (el.clientWidth - tab.offsetWidth) / 2, behavior: "smooth" });
  }, [path, savedCount]);

  return (
    <nav aria-label="Account" className="rounded-band border border-line bg-panel p-2">
      <ul ref={list} className="no-scrollbar relative flex gap-1 overflow-x-auto rounded-card min-[960px]:grid">
        {TABS.map(({ href, label, icon: Icon }) => {
          const here = isHere(href, path);
          return (
            <li key={href} className="flex-none">
              <Link href={href} scroll={false} aria-current={here ? "page" : undefined} className={`relative flex min-h-12 items-center gap-3 rounded-card px-4 text-[15px] transition-colors ${here ? "font-semibold text-page" : "font-medium text-ink-2 hover:bg-white/5 hover:text-ink"}`}>
                {here && <m.span layoutId="account-marker" transition={{ type: "spring", stiffness: 420, damping: 38 }} className="absolute inset-0 rounded-card bg-ink" />}
                <Icon size={18} strokeWidth={1.75} className="relative" />
                <span className="relative">{label}</span>
                {counts[href] ? <span className={`relative ml-auto grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-xs font-bold ${here ? "bg-page/12" : "bg-raised text-ink"}`}>{counts[href]}</span> : null}
              </Link>
            </li>
          );
        })}
      </ul>
      <form action={logout} className="mt-2 border-t border-line pt-2 max-[959px]:hidden">
        <button type="submit" className="flex min-h-12 w-full items-center gap-3 rounded-card px-4 text-[15px] font-medium text-ink-2 transition-colors hover:bg-white/5 hover:text-ink">
          <LogOut size={18} strokeWidth={1.75} />
          Log out
        </button>
      </form>
    </nav>
  );
}

/** Shortcuts that already say what is behind them. */
export function QuickTiles({ active, orders }: { active: number; orders: number }) {
  const { saved } = useStore();
  const notes: Record<string, string> = {
    "/account/orders": active ? `${active} on the way` : orders ? "All finished" : "None yet",
    "/account/saved": saved.length ? `${saved.length} ${saved.length === 1 ? "product" : "products"}` : "Nothing saved",
    "/account/support": "Questions and contact",
    "/account/security": "Password and log out",
  };
  return (
    <ul className="grid flex-1 grid-cols-2 gap-3">
      {TABS.filter((t) => notes[t.href]).map(({ href, label, icon: Icon }) => (
        <li key={href}>
          <Link href={href} className="group flex h-full min-h-[124px] flex-col rounded-card border border-line bg-card p-4 transition-colors hover:border-line-strong hover:bg-raised">
            <Icon size={20} strokeWidth={1.75} className="mb-auto text-ink-3 transition-colors group-hover:text-ink" />
            <span className="mt-5 font-semibold">{label}</span>
            <span className="text-sm text-ink-2">{notes[href]}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
