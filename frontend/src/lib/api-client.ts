import { toast } from "@/components/ui/toaster";

/** What the API answers when it refuses or fails (backend.md §4.4). Without an answer: status 0, code NETWORK. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly fields?: Record<string, string>;
  /** PUBLISH_CHECK_FAILED: "photo", "variants", "prices:<SKU>" */
  readonly missing?: string[];
  /** VERSION_CONFLICT: when and by whom it was changed */
  readonly updatedAt?: string;
  /** INVALID_STATUS_TRANSITION: the status it has now. updatedAt and updatedBy say since when and by whom. */
  readonly currentStatus?: string;
  readonly updatedBy?: string | null;
  /** CONFLICT when a category is deleted: how many products and subcategories stand in the way */
  readonly blocking?: { products: number; archivedProducts: number; children: number };
  readonly requestId?: string;

  constructor(status: number, error: Partial<Omit<ApiError, "status">> = {}) {
    super(error.message ?? "Something went wrong. Please try again.");
    this.name = "ApiError";
    this.status = status;
    this.code = error.code ?? "INTERNAL";
    this.fields = error.fields;
    this.missing = error.missing;
    this.updatedAt = error.updatedAt;
    this.currentStatus = error.currentStatus;
    this.updatedBy = error.updatedBy;
    this.blocking = error.blocking;
    this.requestId = error.requestId;
  }
}

/** No answer, or not a clear one: the server may have done it all the same. */
export const isUnclear = (error: unknown) =>
  !(error instanceof ApiError) || error.status === 0 || error.status >= 500 || error.code === "REQUEST_IN_PROGRESS";

const BASE = "/api/v1";

const offline = () =>
  new ApiError(0, { code: "NETWORK", message: "No connection to the server. Check your internet and try again." });

/** An answer that isn't ours, such as an error page of the web server, has no `error` in it. */
function parse(status: number, text: string) {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ApiError(status);
  }
  if (status >= 200 && status < 300) return data;
  throw new ApiError(status, (data as { error?: Partial<ApiError> } | null)?.error);
}

type Options = { body?: unknown; query?: Record<string, string | number | null | undefined>; idempotencyKey?: string };

export async function api<T>(method: string, path: string, { body, query, idempotencyKey }: Options = {}): Promise<T> {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(query ?? {})) {
    if (value !== null && value !== undefined && value !== "") search.set(name, String(value));
  }
  let status: number;
  let text: string;
  try {
    const response = await fetch(`${BASE}${path}${search.size ? `?${search}` : ""}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        ...(body !== undefined && { "Content-Type": "application/json" }),
        ...(idempotencyKey && { "Idempotency-Key": idempotencyKey }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    status = response.status;
    text = await response.text();
  } catch {
    throw offline();
  }
  return parse(status, text) as T;
}

/** XMLHttpRequest, because fetch can't say how much of a file has been sent. */
export function sendFile<T>(
  path: string,
  form: FormData,
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", BASE + path);
    request.upload.onprogress = (event) => event.lengthComputable && onProgress?.(event.loaded / event.total);
    request.onload = () => {
      try {
        resolve(parse(request.status, request.responseText) as T);
      } catch (error) {
        reject(error);
      }
    };
    request.onerror = () => reject(offline());
    request.onabort = () => reject(new DOMException("Upload cancelled", "AbortError"));
    signal?.addEventListener("abort", () => request.abort(), { once: true });
    if (signal?.aborted) request.abort();
    request.send(form);
  });
}

/** For an action without a place of its own for the message. */
export const toastError = (error: unknown) =>
  error instanceof ApiError
    ? toast.error(error.message, error.requestId)
    : toast.error("Something went wrong. Please try again.");
