import "server-only";

import { cookies } from "next/headers";

/** The website's PHP API. next.config.ts sends the browser's /api and /media calls to the same place. */
export const API = process.env.API_ORIGIN ?? "http://127.0.0.1:8084";

/** The login cookie. The API gives it the first name over https and the second on a PC: backend/src/Auth/Cookies.php. */
const NAMES = ["__Host-sv_session", "sv_session"];

/** The API refused. `message` is written for the buyer; `fields` has one per wrong value, under the API's own names. */
export class Refused extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
  ) {
    super(message);
  }
}

/** Whether this browser has a login at all. Only the API knows if it still counts. */
export const hasLogin = async () => {
  const jar = await cookies();
  return NAMES.some((name) => jar.has(name));
};

/** Calls the API as the buyer who is logged in on this browser. Throws `Refused`, or another error when there is no clear answer. */
export async function api<T = unknown>(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body?: unknown, key?: string): Promise<T> {
  const jar = await cookies();
  const login = NAMES.flatMap((name) => (jar.has(name) ? [`${name}=${jar.get(name)!.value}`] : [])).join("; ");
  const response = await fetch(`${API}/api/v1${path}`, {
    method,
    headers: {
      ...(login && { Cookie: login }),
      ...(key && { "Idempotency-Key": key }),
      // Next has already checked that a form was sent from our own pages.
      ...(method !== "GET" && { "Content-Type": "application/json", "Sec-Fetch-Site": "same-origin" }),
    },
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const answer = await response.json();
  if (!response.ok) {
    const { code = "", message = "", fields } = answer.error ?? {};
    if (response.status >= 500) throw new Error(`${method} ${path} answered ${response.status}.`);
    throw new Refused(response.status, code, message, fields);
  }

  // Logging in and out: the API decides about the cookie, and the browser gets it from us.
  for (const line of response.headers.getSetCookie()) {
    const [name = "", value = ""] = line.split(";", 1)[0]!.split("=");
    if (!NAMES.includes(name)) continue;
    jar.set(name, value, { httpOnly: true, sameSite: "lax", path: "/", secure: name.startsWith("__Host-"), maxAge: Number(/max-age=(\d+)/i.exec(line)?.[1] ?? 0) });
  }
  return answer as T;
}
