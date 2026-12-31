import { Laptop, LogOut } from "lucide-react";
import type { Metadata } from "next";

import { Panel } from "@/components/account-parts";
import { PasswordForm } from "@/components/profile-form";
import { logout } from "@/lib/actions";
import { DAYS, passwordInEnv, requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Security", robots: { index: false } };

export default async function SecurityPage() {
  const { email } = await requireUser("/account/security");
  return (
    <div className="grid grid-cols-1 gap-4">
      <PasswordForm fixed={passwordInEnv(email)} />
      <Panel title="This device" icon={Laptop}>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-card p-5">
          <div className="min-w-0">
            <p className="font-semibold break-words">{email}</p>
            <p className="mt-0.5 text-[15px] text-ink-2">Stays logged in for {DAYS} days after you log in.</p>
          </div>
          <form action={logout}>
            <button type="submit" className="pill">
              <LogOut size={16} strokeWidth={2} />
              Log out
            </button>
          </form>
        </div>
      </Panel>
    </div>
  );
}
