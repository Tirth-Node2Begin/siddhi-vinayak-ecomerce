"use client";

import { Laptop, LogOut } from "lucide-react";

import { logout } from "@/lib/actions";
import { DAYS } from "@/lib/auth";

import { Panel } from "./account-parts";
import { useAccount } from "./logged-in";
import { PasswordForm } from "./profile-form";

export function AccountSecurity() {
  const { email } = useAccount().user;
  return (
    <div className="grid grid-cols-1 gap-4">
      <PasswordForm />
      <Panel title="This device" icon={Laptop}>
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-line bg-card p-5">
          <div className="min-w-0">
            <p className="font-semibold break-words">{email}</p>
            <p className="mt-0.5 text-[15px] text-ink-2">Stays logged in until you have been away for {DAYS} days.</p>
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
