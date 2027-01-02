"use client";

import { ChevronDown, Menu, ShoppingCart } from "lucide-react";
import { useMotionValueEvent, useScroll } from "motion/react";
import * as m from "motion/react-m";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { SERVICES } from "@/data/store";
import { logout } from "@/lib/actions";
import { setDrawer, useStore } from "@/lib/cart";
import { useCatalogue } from "@/lib/catalogue-context";

import { AccountMenu, type MenuUser } from "./account-menu";
import { Avatar } from "./avatar";
import { Dialog } from "./dialog";
import { Logo } from "./logo";
import { ProductLink } from "./product-link";

const MENUS = [
  { id: "products", href: "/products", label: "Products", width: 880 },
  { id: "services", href: "/services", label: "Services", width: 640 },
] as const;
type User = MenuUser | null;
type MegaId = (typeof MENUS)[number]["id"];
type MenuId = MegaId | "account";

/** As many products as the menu has room for. The category's page shows them all. */
const MENU_ROWS = 7;

const LINKS = [
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact us" },
];

const textCls = "flex h-11 items-center rounded-control px-3.5 text-[15px] font-medium transition-colors";
const linkCls = `${textCls} hover:bg-raised`;
/** The current page is red, on a plate of its own. */
const plate = (here: boolean) => (here ? "bg-raised text-red-600" : "text-ink-2 hover:text-ink");

/** `known` is false until it is clear whether someone is logged in. Until then the place for it stays empty. */
export function Navbar({ user, known }: { user: User; known: boolean }) {
  const path = usePathname();
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState<MenuId | null>(null);
  const [sheet, setSheet] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 40));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMenu(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const hoverOpen = (id: MenuId | null) => (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    clearTimeout(closeTimer.current);
    if (id) setMenu(id);
    else closeTimer.current = setTimeout(() => setMenu(null), 160);
  };

  // A mouse has already opened the menu by hovering, so its click must not close it.
  const toggle = (id: MenuId) => (e: React.MouseEvent) => {
    clearTimeout(closeTimer.current);
    const toggles = e.detail === 0 || (e.nativeEvent as PointerEvent).pointerType === "touch";
    setMenu(toggles && menu === id ? null : id);
  };
  const current = (href: string) => (path === href ? ("page" as const) : undefined);

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 px-5 pt-5 min-[960px]:px-8 min-[960px]:pt-6">
      <div
        className={`pointer-events-auto relative mx-auto transition-[max-width] duration-500 ease-out-soft ${scrolled ? "max-w-[1120px]" : "max-w-[1288px]"}`}
        onPointerLeave={hoverOpen(null)}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setMenu(null)}
      >
        <div className="flex h-16 items-center gap-2 rounded-card border border-line bg-page/90 pr-2.5 pl-3 shadow-[0_10px_30px_-16px_rgb(59_9_9/0.3)] backdrop-blur-xl">
          <Logo />

          <nav aria-label="Main" className="mx-auto hidden items-center gap-1 min-[1120px]:flex">
            <Link href="/" aria-current={current("/")} className={`${linkCls} ${plate(path === "/")}`} onPointerEnter={hoverOpen(null)}>
              Home
            </Link>
            {/* The word opens the page. Hovering, or the arrow by tap or keyboard, opens the menu. */}
            {MENUS.map(({ id, href, label }) => (
              <div key={id} onPointerEnter={hoverOpen(id)} className={`flex rounded-control transition-colors hover:bg-raised ${menu === id || path === href ? "bg-raised" : ""}`}>
                <Link href={href} aria-current={current(href)} onClick={() => setMenu(null)} className={`${textCls} pr-1 ${path === href ? "text-red-600" : menu === id ? "text-ink" : "text-ink-2 hover:text-ink"}`}>
                  {label}
                </Link>
                <button
                  type="button"
                  aria-label={`${label} menu`}
                  aria-expanded={menu === id}
                  aria-controls="mega-menu"
                  onClick={toggle(id)}
                  className="grid h-11 w-8 place-items-center rounded-control pr-1.5 text-ink-2"
                >
                  <ChevronDown size={16} strokeWidth={1.75} className={`transition-transform ${menu === id ? "rotate-180" : ""}`} />
                </button>
              </div>
            ))}
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} aria-current={current(l.href)} className={`${linkCls} ${plate(path === l.href)}`} onPointerEnter={hoverOpen(null)}>
                {l.label}
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-2 min-[1120px]:ml-0">
            <div onPointerEnter={hoverOpen(null)}>
              <CartButton />
            </div>
            <div className="flex items-center gap-2 max-sm:hidden">
              {user ? (
                <>
                  <div onPointerEnter={hoverOpen("account")} onPointerLeave={hoverOpen(null)} className={`relative flex rounded-full transition-colors hover:bg-raised ${menu === "account" || path.startsWith("/account") ? "bg-raised" : ""}`}>
                    <Link href="/account" aria-current={current("/account")} aria-label="Your account" onClick={() => setMenu(null)} className="flex h-11 items-center gap-2.5 rounded-full p-1">
                      <Avatar name={user.name} photo={user.photo} />
                      <span className="max-w-[14ch] truncate text-[15px] font-medium max-xl:hidden">{user.name.split(" ")[0]}</span>
                    </Link>
                    <button type="button" aria-label="Account menu" aria-expanded={menu === "account"} aria-controls="account-menu" onClick={toggle("account")} className="grid h-11 w-8 place-items-center rounded-full pr-1.5 text-ink-2">
                      <ChevronDown size={16} strokeWidth={1.75} className={`transition-transform ${menu === "account" ? "rotate-180" : ""}`} />
                    </button>
                    {menu === "account" && <AccountMenu user={user} close={() => setMenu(null)} />}
                  </div>
                  <form action={logout} onPointerEnter={hoverOpen(null)}>
                    <button type="submit" className={linkCls}>
                      Log out
                    </button>
                  </form>
                </>
              ) : (
                <Link href="/login" aria-current={current("/login")} className={`${linkCls} ${known ? "" : "invisible"}`}>
                  Log in
                </Link>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSheet(true)}
            aria-label="Menu"
            className="grid size-11 flex-none place-items-center rounded-control transition-colors hover:bg-raised min-[1120px]:hidden"
          >
            <Menu size={22} strokeWidth={1.75} />
          </button>
        </div>

        {menu && menu !== "account" && <MegaMenu menu={menu} close={() => setMenu(null)} />}
      </div>

      <div className="pointer-events-auto">
        <PhoneMenu user={user} open={sheet} onClose={() => setSheet(false)} />
      </div>
    </header>
  );
}

function CartButton() {
  const { count } = useStore();
  return (
    <button type="button" onClick={() => setDrawer(true)} aria-label={count ? `Cart, ${count} ${count === 1 ? "product" : "products"}` : "Cart"} className="relative grid size-11 flex-none place-items-center rounded-control transition-colors hover:bg-raised">
      <ShoppingCart size={21} strokeWidth={1.75} />
      {count > 0 && (
        // A new key replays the pop each time the count changes.
        <m.span key={count} initial={{ scale: 0.4 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 520, damping: 18 }} className="absolute top-0.5 right-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-red-600 px-1 text-[11px] font-bold text-white tabular-nums">
          {count}
        </m.span>
      )}
    </button>
  );
}

/** One panel for every menu: it changes width and height instead of closing and reopening. */
function MegaMenu({ menu, close }: { menu: MegaId; close: () => void }) {
  const content = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  const width = MENUS.find((x) => x.id === menu)!.width;

  useEffect(() => {
    if (!content.current) return;
    const ro = new ResizeObserver(([entry]) => setHeight(entry!.target.clientHeight));
    ro.observe(content.current);
    return () => ro.disconnect();
  }, [menu]);

  return (
    // The top padding keeps the pointer inside the menu while it crosses the gap.
    <div id="mega-menu" className="absolute top-full left-1/2 hidden -translate-x-1/2 pt-2 min-[960px]:block">
      <m.div
        initial={{ opacity: 0, y: -8, width }}
        animate={{ opacity: 1, y: 0, width, height }}
        transition={{ duration: 0.28, ease: [0.2, 0, 0, 1] }}
        className="overflow-clip rounded-band border border-line bg-card shadow-pop"
      >
        <m.div key={menu} ref={content} initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ width: width - 2 }} className="p-3">
          {menu === "products" ? <ProductsMenu close={close} /> : <ServicesMenu close={close} />}
        </m.div>
      </m.div>
    </div>
  );
}

function ProductsMenu({ close }: { close: () => void }) {
  const { categories, products, ready } = useCatalogue();
  const [slug, setSlug] = useState("");
  const active = categories.find((c) => c.slug === slug) ?? categories[0];
  if (!active) return <p className="p-4 text-[15px] text-ink-2">{ready ? "No products to show yet." : "One moment"}</p>;
  const inside = products.filter((p) => p.category === active.slug);
  return (
    <div className="grid grid-cols-[250px_1fr_270px] gap-3">
      <ul>
        {categories.map((c) => (
          <li key={c.slug}>
            <Link
              href={`/products?category=${c.slug}`}
              onClick={close}
              onPointerEnter={() => setSlug(c.slug)}
              onFocus={() => setSlug(c.slug)}
              className={`flex min-h-14 items-center rounded-card px-4 text-[15px] font-semibold transition-colors ${active === c ? "bg-raised text-red-600" : "text-ink-2"}`}
            >
              {c.name}
            </Link>
          </li>
        ))}
      </ul>
      <ul className="py-2 pl-3">
        {inside.slice(0, MENU_ROWS).map((x) => (
          <li key={x.id}>
            <ProductLink slug={x.id} onClick={close} className="flex min-h-11 items-center rounded-control px-3 text-[15px] text-ink-2 transition-colors hover:bg-raised hover:text-ink">
              {x.name}
            </ProductLink>
          </li>
        ))}
        {inside.length > MENU_ROWS && (
          <li>
            <Link href={`/products?category=${active.slug}`} onClick={close} className="flex min-h-11 items-center rounded-control px-3 text-[15px] font-semibold underline-offset-4 hover:underline">
              All {inside.length} products
            </Link>
          </li>
        )}
      </ul>
      <Link href={`/products?category=${active.slug}`} onClick={close} className="relative min-h-[280px] overflow-clip rounded-card bg-raised">
        <Image key={active.slug} src={active.image} alt="" fill sizes="270px" className="object-cover" />
        <span className="absolute inset-x-2 bottom-2 rounded-[14px] bg-page/90 px-4 py-3">
          <span className="block text-sm font-semibold">{active.name}</span>
          <span className="block text-[13px] text-ink-2">{active.blurb}</span>
        </span>
      </Link>
    </div>
  );
}

function ServicesMenu({ close }: { close: () => void }) {
  return (
    <ul className="grid grid-cols-2 gap-1">
      {SERVICES.map((s) => (
        <li key={s.id}>
          <Link href={`/services#${s.id}`} onClick={close} className="flex h-full items-center gap-4 rounded-card p-3 transition-colors hover:bg-raised">
            <Image src={s.image} alt="" width={64} height={64} className="size-16 flex-none rounded-control object-cover" />
            <span className="text-[15px] font-semibold">{s.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function PhoneMenu({ user, open, onClose }: { user: User; open: boolean; onClose: () => void }) {
  const { categories, products } = useCatalogue();
  return (
    <Dialog open={open} onClose={onClose} title="Menu" className="from-right top-3 right-3 bottom-3 left-auto m-0 h-auto max-h-none w-[min(400px,calc(100vw-24px))]">
      <nav aria-label="Phone" className="flex-1 overflow-y-auto px-3 pb-4">
        <Link href="/" onClick={onClose} className="flex min-h-14 items-center px-4 font-semibold">
          Home
        </Link>
        <Link href="/products" onClick={onClose} className="flex min-h-14 items-center px-4 font-semibold">
          All products
        </Link>
        {categories.map((c) => (
          <details key={c.slug} name="phone-menu" className="group rounded-card open:bg-panel">
            <summary className="flex min-h-14 list-none items-center justify-between px-4 font-semibold [&::-webkit-details-marker]:hidden">
              {c.name}
              <ChevronDown size={18} strokeWidth={1.75} className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="px-4 pb-3">
              {products.filter((p) => p.category === c.slug).map((x) => (
                <ProductLink key={x.id} slug={x.id} onClick={onClose} className="flex min-h-11 items-center text-ink-2">
                  {x.name}
                </ProductLink>
              ))}
            </div>
          </details>
        ))}
        <div className="mx-4 my-2 border-t border-line" />
        {/* Contact has its own button at the bottom of this menu. */}
        {[{ href: "/services", label: "Services" }, ...LINKS.filter((l) => l.href !== "/contact")].map((l) => (
          <Link key={l.href} href={l.href} onClick={onClose} className="flex min-h-14 items-center px-4 font-semibold">
            {l.label}
          </Link>
        ))}
      </nav>
      <div className="grid grid-cols-2 gap-2 border-t border-line p-4">
        {user && (
          <Link href="/account" onClick={onClose} className="col-span-2 mb-1 flex min-h-14 items-center gap-3 rounded-card bg-raised px-3 font-semibold">
            <Avatar name={user.name} photo={user.photo} />
            <span className="min-w-0 flex-1 truncate">{user.name}</span>
            <span className="pr-1 text-sm font-normal text-ink-2">Account</span>
          </Link>
        )}
        {user ? (
          <form action={logout} onSubmit={onClose}>
            <button type="submit" className="btn w-full border border-line-strong hover:bg-raised">
              Log out
            </button>
          </form>
        ) : (
          <Link href="/login" onClick={onClose} className="btn border border-line-strong hover:bg-raised">
            Log in
          </Link>
        )}
        <Link href="/contact" onClick={onClose} className="btn btn-red">
          Contact us
        </Link>
      </div>
    </Dialog>
  );
}
