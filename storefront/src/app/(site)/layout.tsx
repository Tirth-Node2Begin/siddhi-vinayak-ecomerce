import { CartDrawer } from "@/components/cart-drawer";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { getUser } from "@/lib/auth";
import { isOpen } from "@/lib/order-status";
import { getOrders } from "@/lib/orders";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const user = await getUser();
  const open = user ? getOrders(user.id).filter((o) => isOpen(o.status)) : [];
  return (
    <>
      <Navbar user={user && { name: user.name, email: user.email, photo: user.photo, active: open.length, order: open[0] && { number: open[0].number, status: open[0].status } }} />
      <main id="main">{children}</main>
      <Footer />
      <CartDrawer />
    </>
  );
}
