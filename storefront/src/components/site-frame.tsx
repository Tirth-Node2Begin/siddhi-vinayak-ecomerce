"use client";

import { useLayoutEffect } from "react";

import { CatalogueProvider } from "@/lib/catalogue-context";
import { isOpen } from "@/lib/order-status";
import { startShop, useShop } from "@/lib/shop";

import { CartDrawer } from "./cart-drawer";
import { Footer } from "./footer";
import { Logo } from "./logo";
import { Navbar } from "./navbar";

/** Around every page of the shop: the menu, the footer and the cart, with the catalogue and the account behind them. */
export function SiteFrame({ children }: { children: React.ReactNode }) {
  const { shelves, failed, known, user, orders } = useShop();
  useLayoutEffect(startShop, []);

  if (failed) return <Unavailable />;
  const open = orders.filter((o) => isOpen(o.status));
  return (
    <CatalogueProvider shelves={shelves}>
      <Navbar known={known} user={user && { name: user.name, email: user.email, photo: user.photo, active: open.length, order: open[0] && { number: open[0].number, status: open[0].status } }} />
      <main id="main">{children}</main>
      <Footer />
      <CartDrawer />
    </CatalogueProvider>
  );
}

function Unavailable() {
  return (
    <main id="main" className="wrap flex min-h-svh flex-col py-8">
      {/* Keeps a short breakdown out of search results. */}
      <meta name="robots" content="noindex" />
      <div className="self-start">
        <Logo />
      </div>
      <div className="my-auto grid justify-items-start gap-5 py-16">
        <h1 className="text-[clamp(2.5rem,1.4rem+5vw,6rem)] leading-[0.98] font-bold tracking-[-0.05em]">We&apos;ll be right back</h1>
        <p className="max-w-md text-lg text-ink-2">Our products can&apos;t be loaded at the moment. Your cart is safe in this browser.</p>
        {/* A plain link, so the browser asks the server again. */}
        <a href="" className="btn btn-red">
          Try again
        </a>
      </div>
    </main>
  );
}
