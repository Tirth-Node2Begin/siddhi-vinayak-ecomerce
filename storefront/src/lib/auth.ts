import { createHmac, randomBytes, scrypt as scryptCb, scryptSync, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

import { db as open } from "./db";

const COOKIE = "sv_session";
/** How long a device stays logged in. */
export const DAYS = 30;
const { LOGIN_EMAIL, LOGIN_PASSWORD, LOGIN_NAME = "Account", SESSION_SECRET } = process.env;

export type Account = { id: number; name: string; email: string; mobile: string | null; business: string; gstin: string; photo: string; created_at: string };
type User = Account & { password: string; fails: number; locked_until: number };

const scrypt = promisify(scryptCb) as (password: string, salt: string, length: number) => Promise<Buffer>;

async function hash(password: string) {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${(await scrypt(password, salt, 64)).toString("hex")}`;
}
async function matches(password: string, stored: string) {
  const [salt = "", key = ""] = stored.split(":");
  return timingSafeEqual(await scrypt(password, salt, 64), Buffer.from(key, "hex"));
}
/** Checked when the email is unknown, so the answer takes just as long. */
const DUMMY = `${"0".repeat(32)}:${"0".repeat(128)}`;

let seeded = false;
/** The account in .env always exists and follows the password written there. */
function db() {
  const d = open();
  if (!seeded && LOGIN_EMAIL && LOGIN_PASSWORD) {
    const email = LOGIN_EMAIL.toLowerCase();
    const [salt = "", key] = ((d.prepare("SELECT password FROM users WHERE email = ?").get(email)?.password as string) ?? "").split(":");
    if (scryptSync(LOGIN_PASSWORD, salt, 64).toString("hex") !== key) {
      const fresh = randomBytes(16).toString("hex");
      d.prepare("INSERT INTO users (name, email, password) VALUES (?, ?, ?) ON CONFLICT (email) DO UPDATE SET password = excluded.password").run(
        LOGIN_NAME,
        email,
        `${fresh}:${scryptSync(LOGIN_PASSWORD, fresh, 64).toString("hex")}`,
      );
    }
  }
  seeded = true;
  return d;
}

/** The password hash is part of the key, so changing a password ends that account's sessions. */
const sign = (user: User, expires: string) =>
  createHmac("sha256", `${SESSION_SECRET}\n${user.password}`).update(`${user.id}.${expires}`).digest("base64url");

export async function login(email: string, password: string): Promise<"ok" | "wrong" | "locked" | "unavailable"> {
  if (!SESSION_SECRET) return "unavailable";
  const user = db().prepare("SELECT * FROM users WHERE email = ?").get(email.trim().toLowerCase()) as User | undefined;
  if (user && user.locked_until > Date.now()) return "locked";
  const ok = await matches(password, user?.password ?? DUMMY);
  if (!user) return "wrong";
  if (!ok) {
    // Five wrong passwords in a row lock the account for 15 minutes (backend.md 4.8).
    db()
      .prepare("UPDATE users SET locked_until = CASE WHEN fails >= 4 THEN ? ELSE 0 END, fails = CASE WHEN fails >= 4 THEN 0 ELSE fails + 1 END WHERE id = ?")
      .run(Date.now() + 15 * 60_000, user.id);
    return "wrong";
  }
  db().prepare("UPDATE users SET fails = 0, locked_until = 0 WHERE id = ?").run(user.id);
  await startSession(user);
  return "ok";
}

export async function register(name: string, mobile: string, email: string, password: string): Promise<"ok" | "taken" | "unavailable"> {
  if (!SESSION_SECRET) return "unavailable";
  const user = db()
    .prepare("INSERT INTO users (name, mobile, email, password) VALUES (?, ?, ?, ?) ON CONFLICT (email) DO NOTHING RETURNING *")
    .get(name, mobile, email, await hash(password)) as User | undefined;
  if (!user) return "taken";
  await startSession(user);
  return "ok";
}

async function startSession(user: User) {
  const expires = String(Date.now() + DAYS * 86_400_000);
  (await cookies()).set(COOKIE, `${user.id}.${expires}.${sign(user, expires)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DAYS * 86_400,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

/** Whoever is logged in, or null. Never includes the password hash. */
export const getUser = cache(async (): Promise<Account | null> => {
  const [id, expires = "", signature = ""] = (await cookies()).get(COOKIE)?.value.split(".") ?? [];
  if (!SESSION_SECRET || !id || !(Number(expires) > Date.now())) return null;
  const user = db().prepare("SELECT * FROM users WHERE id = ?").get(Number(id) || 0) as User | undefined;
  if (!user) return null;
  const expected = Buffer.from(sign(user, expires));
  const given = Buffer.from(signature);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  const { name, email, mobile, business, gstin, photo, created_at } = user;
  return { id: user.id, name, email, mobile, business, gstin, photo, created_at };
});

/** For pages and actions that need an account: sends visitors to Log in and brings them back. */
export async function requireUser(next = "/account"): Promise<Account> {
  return (await getUser()) ?? redirect(`/login?next=${encodeURIComponent(next)}`);
}

export const updateProfile = (id: number, p: Pick<Account, "name" | "mobile" | "business" | "gstin" | "photo">) =>
  db().prepare("UPDATE users SET name = ?, mobile = ?, business = ?, gstin = ?, photo = ? WHERE id = ?").run(p.name, p.mobile, p.business, p.gstin, p.photo, id);

/** The .env account's password is written in .env, so it can't be changed from the site. */
export const passwordInEnv = (email: string) => email === LOGIN_EMAIL?.toLowerCase();

/** Every other device is logged out, because sessions are signed with the password hash. */
export async function changePassword(account: Account, current: string, next: string): Promise<"ok" | "wrong" | "locked"> {
  const result = await login(account.email, current);
  if (result !== "ok") return result === "locked" ? "locked" : "wrong";
  const user = db().prepare("UPDATE users SET password = ? WHERE id = ? RETURNING *").get(await hash(next), account.id) as User;
  await startSession(user);
  return "ok";
}
