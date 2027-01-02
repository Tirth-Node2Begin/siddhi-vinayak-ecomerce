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

/**
 * Calls the website's PHP API from the browser, on this same address. The login is a cookie that only the browser and the
 * API can read, so who someone is gets decided there. Throws `Refused`, or another error when there is no clear answer.
 */
export async function api<T = unknown>(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, body?: unknown, key?: string): Promise<T> {
  const response = await fetch(`/api/v1${path}`, {
    method,
    headers: {
      ...(key && { "Idempotency-Key": key }),
      ...(method !== "GET" && { "Content-Type": "application/json" }),
    },
    body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const answer = await response.json();
  if (response.ok) return answer as T;
  const { code = "", message = "", fields } = answer.error ?? {};
  if (response.status >= 500) throw new Error(`${method} ${path} answered ${response.status}.`);
  throw new Refused(response.status, code, message, fields);
}
