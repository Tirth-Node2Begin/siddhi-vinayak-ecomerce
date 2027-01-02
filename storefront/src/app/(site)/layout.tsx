import { connection } from "next/server";

import { CartDrawer } from "@/components/cart-drawer";
import { Footer } from "@/components/footer";
import { Logo } from "@/components/logo";
import { Navbar } from "@/components/navbar";
import { getUser } from "@/lib/auth";
import { getCatalogue } from "@/lib/catalogue";
import { CatalogueProvider } from "@/lib/catalogue-context";
import { isOpen } from "@/lib/order-status";
import { getOrders } from "@/lib/orders";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  // Outside the catch below: no page may be built ahead of time with yesterday's catalogue, or with none.
  await connection();
  const loaded = await Promise.all([getCatalogue(), getUser().then(async (user) => ({ user, orders: user ? await getOrders() : [] }))]).catch((e: unknown) => {
    console.error("The website API did not answer:", e);
    return null;
  });
  // Every page needs the catalogue, so none is shown without it. Nor does someone who is logged in get shown as a stranger.
  if (!loaded) return <Unavailable />;

  const [catalogue, { user, orders }] = loaded;
  const open = orders.filter((o) => isOpen(o.status));
  return (
    <CatalogueProvider catalogue={catalogue}>
      <Navbar user={user && { name: user.name, email: user.email, photo: user.photo, active: open.length, order: open[0] && { number: open[0].number, status: open[0].status } }} />
      <main id="main">{children}</main>
      <Footer company={catalogue.company} categories={catalogue.categories} />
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
