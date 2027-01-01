import type { FormState } from "./actions";
import { cleanMobile, RULES } from "./validate";
import { uuid } from "./uuid";

/** What a quote request is about. `product` is the CRM's id, not the slug. */
export type About = { productId: string; variantId?: string; quantity?: number };

/** The last request that got no clear answer. Sending the same text again uses the same key, so staff never get it twice. */
let open: { body: string; key: string } | undefined;

/** Sends the contact form or a quote request to the website API. Staff find it in the CRM under Enquiries. */
export async function sendEnquiry(form: FormData, about?: About): Promise<FormState> {
  const text = (key: string) => String(form.get(key) ?? "").trim();
  const values = { name: text("name"), mobile: cleanMobile(text("mobile")), email: text("email"), message: text("message") };
  const errors: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    const error = key === "email" && !value ? undefined : RULES[key]!(value);
    if (error) errors[key] = error;
  }
  if (Object.keys(errors).length) return { errors, values };

  const { email, ...rest } = values;
  const body = JSON.stringify({ ...rest, ...(email && { email }), ...about });
  if (open?.body !== body) open = { body, key: uuid() };
  const failed = (error: string): FormState => ({ errors: { form: error }, values });
  try {
    const response = await fetch("/api/v1/store/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": open.key },
      body,
      signal: AbortSignal.timeout(20_000),
    });
    const answer = await response.json();
    if (response.ok) {
      open = undefined;
      return { errors: {}, values: {}, ok: `Sent. Your reference is ${answer.enquiryNumber}. We'll get back to you.` };
    }
    if (response.status === 429) return failed("Too many messages just now. Try again in an hour, or call us.");
    // Only the boxes on the form can show their own mistake.
    const fields = Object.fromEntries(Object.entries((answer.error?.fields ?? {}) as Record<string, string>).filter(([key]) => key in values));
    if (Object.keys(fields).length) return { errors: fields, values };
    if (response.status < 500) return failed(answer.error?.message ?? "Your message couldn't be sent. Try again, or call us.");
  } catch {
    // No answer, or not one from our API.
  }
  return failed("Your message couldn't be sent. Try again, or call us.");
}
