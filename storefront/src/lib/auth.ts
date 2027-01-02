import { api } from "./api";

/** How long a device stays logged in without being used: backend/src/Auth/StoreSessions.php. */
export const DAYS = 30;

export type Account = { name: string; email: string; mobile: string; business: string; gstin: string; photo: string; createdAt: string };
type Raw = { name: string; email: string; mobile: string | null; businessName: string | null; gstin: string | null; photo: string | null; createdAt: string };

export async function getProfile(): Promise<Account> {
  const { name, email, mobile, businessName, gstin, photo, createdAt } = await api<Raw>("GET", "/account/profile");
  return { name, email, mobile: mobile ?? "", business: businessName ?? "", gstin: gstin ?? "", photo: photo ?? "", createdAt };
}
