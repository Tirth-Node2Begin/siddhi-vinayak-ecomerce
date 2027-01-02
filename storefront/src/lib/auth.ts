import { redirect } from "next/navigation";
import { cache } from "react";

import { api, hasLogin, Refused } from "./api";

/** How long a device stays logged in without being used: backend/src/Auth/StoreSessions.php. */
export const DAYS = 30;

export type Account = { name: string; email: string; mobile: string; business: string; gstin: string; photo: string; createdAt: string };
type Raw = { name: string; email: string; mobile: string | null; businessName: string | null; gstin: string | null; photo: string | null; createdAt: string };

/** Whoever is logged in, or null. Throws when the API can't answer. */
export const getUser = cache(async (): Promise<Account | null> => {
  // Visitors share one rate limit in the API, so nothing is asked for them.
  if (!(await hasLogin())) return null;
  try {
    const { name, email, mobile, businessName, gstin, photo, createdAt } = await api<Raw>("GET", "/account/profile");
    return { name, email, mobile: mobile ?? "", business: businessName ?? "", gstin: gstin ?? "", photo: photo ?? "", createdAt };
  } catch (e) {
    if (e instanceof Refused && (e.status === 401 || e.status === 403)) return null;
    throw e;
  }
});

/** For pages and actions that need an account: sends visitors to Log in and brings them back. */
export async function requireUser(next = "/account"): Promise<Account> {
  return (await getUser()) ?? redirect(`/login?next=${encodeURIComponent(next)}`);
}
