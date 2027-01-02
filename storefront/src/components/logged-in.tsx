"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { loadAccount, useShop } from "@/lib/shop";

/**
 * For pages that need an account: sends visitors to Log in and brings them back. Only for show. What someone may
 * read or change is decided by the API on every call.
 */
export function LoggedIn({ children }: { children: React.ReactNode }) {
  const { known, user, accountFailed } = useShop();
  const router = useRouter();
  const stranger = known && !user;
  useEffect(() => {
    if (stranger) router.replace(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
  }, [stranger, router]);

  if (user) return children;
  if (!accountFailed) return <div className="min-h-svh" aria-busy />;
  return (
    <div className="wrap grid min-h-[80svh] content-center justify-items-start gap-5 pt-32">
      <h1 className="h-section">Your account can&apos;t be opened right now</h1>
      <p className="text-ink-2">Try again in a minute.</p>
      <button type="button" onClick={() => void loadAccount()} className="btn btn-red">
        Try again
      </button>
    </div>
  );
}

/** Whoever is logged in, with their orders and addresses. Only inside `LoggedIn`. */
export function useAccount() {
  const { user, orders, addresses } = useShop();
  if (!user) throw new Error("useAccount needs LoggedIn around it.");
  return { user, orders, addresses };
}
