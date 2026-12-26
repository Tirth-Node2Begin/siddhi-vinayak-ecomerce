import "server-only";

/**
 * Small helpers for /api/v1 route handlers until the full route() wrapper
 * (backend.md §4.11) exists. Error shape and headers follow backend.md §4.4–4.8.
 */

export type ApiErrorCode = "VALIDATION_FAILED" | "FORBIDDEN" | "PAYLOAD_TOO_LARGE" | "INTERNAL";

const STATUS: Record<ApiErrorCode, number> = {
  VALIDATION_FAILED: 422,
  FORBIDDEN: 403,
  PAYLOAD_TOO_LARGE: 413,
  INTERNAL: 500,
};

export function newRequestId(): string {
  return `req_${crypto.randomUUID().replace(/-/g, "").slice(0, 20)}`;
}

function baseHeaders(requestId: string): HeadersInit {
  return {
    "Cache-Control": "private, no-store",
    Vary: "Cookie",
    "X-Request-Id": requestId,
    "X-Content-Type-Options": "nosniff",
  };
}

export function jsonOk(body: unknown, requestId: string): Response {
  return Response.json(body, { status: 200, headers: baseHeaders(requestId) });
}

export function jsonError(
  code: ApiErrorCode,
  message: string,
  requestId: string,
  fields?: Record<string, string>,
): Response {
  return Response.json(
    { error: { code, message, ...(fields ? { fields } : {}), requestId } },
    { status: STATUS[code], headers: baseHeaders(requestId) },
  );
}

/** Non-GET requests must come from our own pages (backend.md §4.8). */
export function isSameOrigin(request: Request): boolean {
  // the Host header, because request.url says 0.0.0.0 when the dev server is open to phones
  const { protocol, host } = new URL(request.url);
  const expected = process.env.APP_ORIGIN ?? `${protocol}//${request.headers.get("host") ?? host}`;
  const origin = request.headers.get("origin");
  if (origin) return origin === expected;
  return request.headers.get("sec-fetch-site") === "same-origin";
}

export class BodyError extends Error {
  constructor(
    public readonly code: "VALIDATION_FAILED" | "PAYLOAD_TOO_LARGE",
    message: string,
  ) {
    super(message);
  }
}

/** Reads a JSON body with a size cap. */
export async function readJsonBody(request: Request, maxBytes: number): Promise<unknown> {
  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) {
    throw new BodyError("VALIDATION_FAILED", "Send the request as JSON.");
  }
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (declared > maxBytes) throw new BodyError("PAYLOAD_TOO_LARGE", "The request is too large.");

  // Read chunk by chunk and stop as soon as the cap is passed, so a request
  // without (or lying about) Content-Length can't make us buffer it all.
  const chunks: Uint8Array[] = [];
  let received = 0;
  const reader = request.body?.getReader();
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new BodyError("PAYLOAD_TOO_LARGE", "The request is too large.");
      }
      chunks.push(value);
    }
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new BodyError("VALIDATION_FAILED", "The request body is not valid JSON.");
  }
}
