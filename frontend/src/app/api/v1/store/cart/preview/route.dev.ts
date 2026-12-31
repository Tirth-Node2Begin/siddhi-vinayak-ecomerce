import { cartPreviewSchema } from "@/shared/schemas/cart";
import { getViewer } from "@/server/auth/viewer";
import { previewCart } from "@/server/services/cart.service";
import { BodyError, isSameOrigin, jsonError, jsonOk, newRequestId, readJsonBody } from "@/server/http/api";

const MAX_BODY_BYTES = 16 * 1024;

/** POST /api/v1/store/cart/preview — price a guest cart for the current viewer. */
export async function POST(request: Request) {
  const requestId = newRequestId();

  if (!isSameOrigin(request)) {
    return jsonError("FORBIDDEN", "This request must come from the store.", requestId);
  }

  let body: unknown;
  try {
    body = await readJsonBody(request, MAX_BODY_BYTES);
  } catch (err) {
    if (err instanceof BodyError) return jsonError(err.code, err.message, requestId);
    throw err;
  }

  const parsed = cartPreviewSchema.safeParse(body);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const path = issue.path.join(".") || "body";
      fields[path] ??= issue.message;
    }
    return jsonError("VALIDATION_FAILED", "Some cart items could not be read.", requestId, fields);
  }

  try {
    const viewer = await getViewer();
    return jsonOk(await previewCart(parsed.data.items, viewer), requestId);
  } catch (err) {
    console.error(JSON.stringify({ requestId, route: "cart.preview", error: String(err) }));
    return jsonError("INTERNAL", `Something went wrong. Reference: ${requestId}`, requestId);
  }
}
