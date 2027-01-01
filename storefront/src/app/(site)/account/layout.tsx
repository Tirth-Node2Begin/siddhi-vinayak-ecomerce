import Link from "next/link";

import { AccountHead, AccountNav } from "@/components/account-nav";
import { Facts } from "@/components/account-parts";
import { Avatar } from "@/components/avatar";
import { requireUser } from "@/lib/auth";
import { getCatalogue } from "@/lib/catalogue";
import { onDay } from "@/lib/dates";
import { isOpen, statusLabel } from "@/lib/order-status";
import { getAddresses, getOrders } from "@/lib/orders";

export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const orders = getOrders(user.id);
  const { company } = await getCatalogue();

  return (
    <>
      <AccountHead orders={orders.length} />
      <div className="wrap grid grid-cols-1 gap-4 py-6 min-[960px]:grid-cols-[290px_1fr] min-[960px]:gap-7 min-[960px]:py-10">
        <aside className="flex min-w-0 flex-col gap-3">
          <div className="rounded-band border border-line bg-panel p-5 max-[959px]:hidden">
            <div className="mb-4 flex items-center gap-3.5">
              <Avatar name={user.name} photo={user.photo} className="size-12 text-base" />
              <div className="min-w-0">
                <p className="truncate font-bold tracking-tight">{user.name}</p>
                <p className="text-sm text-ink-2">Joined {onDay(`${user.created_at.replace(" ", "T")}Z`)}</p>
              </div>
            </div>
            <Facts
              rows={[
                ["Last order", orders[0] ? statusLabel(orders[0].status) : "None yet"],
                ["Delivers to", getAddresses(user.id)[0]?.label ?? "Not set"],
              ]}
            />
          </div>
          {/* The name card scrolls away; the menu and the phone number stay. */}
          <div className="grid grid-cols-1 gap-3 min-[960px]:sticky min-[960px]:top-28">
            <AccountNav active={orders.filter((o) => isOpen(o.status)).length} />
            <div className="rounded-band border border-line bg-panel p-5 max-[959px]:hidden short:hidden">
              <p className="font-bold tracking-tight">Need a person?</p>
              <p className="mt-1 text-[15px] text-ink-2">{company.phone}</p>
              <Link href="/account/support" className="pill mt-4 w-full">
                Contact support
              </Link>
            </div>
          </div>
        </aside>
        <div className="min-h-[50svh] min-w-0">{children}</div>
      </div>
    </>
  );
}
