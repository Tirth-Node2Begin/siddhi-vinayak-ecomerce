import { stateCode } from "@/data/states";

import { api, Refused } from "./api";
import { clearNotes } from "./cart";
import { dropOrderKey } from "./order-key";
import { CANCEL_REASONS } from "./order-status";
import { loadAccount, noteLogin } from "./shop";
import { cleanMobile, RULES } from "./validate";

/** `errors` is keyed by field name; "form" is for errors that belong to no single field. `ok` is set when it worked. */
export type FormState = { errors: Record<string, string>; values: Record<string, string>; ok?: string } | null;

const NO_ANSWER = "We couldn't save this right now. Try again in a minute.";
const text = (form: FormData, key: string) => String(form.get(key) ?? "").trim();
const done = (ok: string): FormState => ({ errors: {}, values: {}, ok });

/** Runs the shared rules on every value that has one. Business name and GSTIN may be empty: not every buyer has them. */
function check(values: Record<string, string>) {
  const errors: Record<string, string> = {};
  for (const [key, value] of Object.entries(values)) {
    const error = !value && (key === "gstin" || key === "business") ? undefined : RULES[key]?.(value);
    if (error) errors[key] = error;
  }
  return errors;
}

/** What the API calls a box that has another name in our forms. */
const BOXES: Record<string, string> = { contactName: "name", line1: "line", businessName: "business", invoiceBusinessName: "business", invoiceGstin: "gstin", currentPassword: "current", newPassword: "password", addressId: "address" };

/** Turns what the API answered into mistakes on the form. `boxes` are the ones this form has; the rest goes above the button. */
function mistakes(e: unknown, boxes: string[], noAnswer = NO_ANSWER): Record<string, string> {
  if (!(e instanceof Refused)) {
    console.error("The website API did not answer:", e);
    return { form: noAnswer };
  }
  // The login has ended. The page notices, and asks to log in again.
  if (e.status === 401) void loadAccount();
  const errors: Record<string, string> = {};
  for (const [key, message] of Object.entries(e.fields)) {
    const box = BOXES[key] ?? key;
    errors[boxes.includes(box) ? box : "form"] = message;
  }
  return Object.keys(errors).length ? errors : { form: e.message || noAnswer };
}

/** Only paths on this site, so a crafted link can't send someone elsewhere after login. */
const nextPath = (form: FormData) => (/^\/(?![/\\])[\w\-./?=&]*$/.test(text(form, "next")) ? text(form, "next") : "/");

/** Opens the page as someone else: everything that was read before is gone. Never answers, so the button stays busy. */
function leave(to: string): Promise<never> {
  window.location.assign(to);
  return new Promise(() => {});
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email");
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { errors: { form: "Enter your email and password." }, values: { email } };
  try {
    await api("POST", "/auth/login", { email, password });
  } catch (e) {
    return { errors: mistakes(e, ["email"], "We can't log you in right now. Try again in a minute."), values: { email } };
  }
  noteLogin(true);
  return leave(nextPath(form));
}

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const name = text(form, "name");
  const email = text(form, "email").toLowerCase();
  const mobile = cleanMobile(text(form, "mobile"));
  const password = String(form.get("password") ?? "");

  const errors = check({ name, mobile, email, password });
  if (Object.keys(errors).length) return { errors, values: { name, mobile, email } };
  try {
    await api("POST", "/auth/signup/customer", { name, mobile, email, password });
  } catch (e) {
    return { errors: mistakes(e, ["name", "mobile", "email", "password"], "We can't make your account right now. Try again in a minute."), values: { name, mobile, email } };
  }
  noteLogin(true);
  return leave(nextPath(form));
}

export async function logout() {
  try {
    await api("POST", "/auth/logout");
  } catch (e) {
    // Without an answer the login may still count, so the page doesn't pretend otherwise.
    console.error("The website API did not answer:", e);
    return;
  }
  noteLogin(false);
  clearNotes();
  dropOrderKey();
  await leave("/");
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const values = { name: text(form, "name"), mobile: cleanMobile(text(form, "mobile")), business: text(form, "business").slice(0, 120), gstin: text(form, "gstin").toUpperCase() };
  const errors = check(values);
  if (Object.keys(errors).length) return { errors, values };
  try {
    await api("PATCH", "/account/profile", { name: values.name, mobile: values.mobile, businessName: values.business || null, gstin: values.gstin || null, photo: text(form, "photo") || null });
  } catch (e) {
    return { errors: mistakes(e, Object.keys(values)), values };
  }
  await loadAccount();
  return done("Profile saved.");
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  const errors = check({ password });
  if (password !== form.get("again")) errors.again = "The two passwords don't match.";
  const current = String(form.get("current") ?? "");
  if (!current) errors.current = "Enter your current password.";
  if (Object.keys(errors).length) return { errors, values: {} };
  try {
    await api("POST", "/auth/password/change", { currentPassword: current, newPassword: password });
  } catch (e) {
    return { errors: mistakes(e, ["current", "password"]), values: {} };
  }
  return done("Password changed. Other devices have been logged out.");
}

export async function saveAddress(_: FormState, form: FormData): Promise<FormState> {
  const values = {
    label: text(form, "label").slice(0, 30) || "Address",
    name: text(form, "name"),
    mobile: cleanMobile(text(form, "mobile")),
    line: text(form, "line"),
    city: text(form, "city"),
    state: text(form, "state"),
    pincode: text(form, "pincode").replace(/\s/g, ""),
  };
  const errors = check(values);
  const state = stateCode(values.state);
  if (!state) errors.form = "Pick a state.";
  if (Object.keys(errors).length) return { errors, values };
  const id = text(form, "id");
  const fields = { label: values.label, contactName: values.name, mobile: values.mobile, line1: values.line, city: values.city, stateCode: state, pincode: values.pincode, isDefault: form.get("default") === "on" };
  let saved: { id: string };
  try {
    saved = id ? await api("PATCH", `/account/addresses/${encodeURIComponent(id)}`, fields) : await api("POST", "/account/addresses", fields);
  } catch (e) {
    return { errors: mistakes(e, ["label", "name", "mobile", "line", "city", "pincode"]), values };
  }
  await loadAccount();
  return done(saved.id);
}

/** For the buttons on an address. Gives back what went wrong, or nothing. One that is already gone only needs a fresh list. */
async function changeAddress(method: "POST" | "DELETE", path: string): Promise<string | undefined> {
  let problem: string | undefined;
  try {
    await api(method, path);
  } catch (e) {
    if (!(e instanceof Refused && e.status === 404)) problem = mistakes(e, []).form;
  }
  await loadAccount();
  return problem;
}
export const setDefaultAddress = async (id: string) => changeAddress("POST", `/account/addresses/${encodeURIComponent(id)}/default`);
export const removeAddress = async (id: string) => changeAddress("DELETE", `/account/addresses/${encodeURIComponent(id)}`);

/** The browser only sends ids, quantities and notes. */
function cartLines(json: string) {
  try {
    const lines: unknown = JSON.parse(json);
    return Array.isArray(lines) ? lines.map((l) => ({ variantId: String(l?.variantId), quantity: Number(l?.qty), note: String(l?.note ?? "").trim().slice(0, 200) || null })) : [];
  } catch {
    return [];
  }
}

/** The API checks prices and stock, and takes all of the order or none of it. */
export async function placeOrder(_: FormState, form: FormData): Promise<FormState> {
  const wantsGst = form.get("gst") === "on";
  const values = { note: text(form, "note").slice(0, 500), business: text(form, "business").slice(0, 120), gstin: text(form, "gstin").toUpperCase(), gst: wantsGst ? "on" : "" };
  const errors: Record<string, string> = {};
  const items = cartLines(text(form, "items"));
  const addressId = text(form, "address");
  if (!items.length) errors.form = "Your cart is empty.";
  else if (items.length > 50) errors.form = "One order can have 50 different products. Place the rest as a second order.";
  if (!addressId) errors.address = "Choose where to deliver.";
  const badGstin = wantsGst && RULES.gstin!(values.gstin);
  if (badGstin) errors.gstin = badGstin;
  const badBusiness = wantsGst && RULES.business!(values.business);
  if (badBusiness) errors.business = badBusiness;
  if (Object.keys(errors).length) return { errors, values };

  let order: { orderNumber: string };
  try {
    // The browser keeps `key` until the order is in, so trying again still gives one order.
    order = await api("POST", "/store/orders", { addressId, items, invoiceBusinessName: wantsGst ? values.business : null, invoiceGstin: wantsGst ? values.gstin : null, customerNote: values.note || null }, text(form, "key"));
  } catch (e) {
    if (e instanceof Refused && (e.code === "OUT_OF_STOCK" || Object.keys(e.fields).some((f) => f.startsWith("items")))) errors.form = "Something in your cart has changed or run short. Open your cart, check it and try again.";
    // An earlier try got no clear answer and was then changed: it may well have been saved.
    else if (e instanceof Refused && e.code === "IDEMPOTENCY_KEY_REUSED") {
      errors.form = "Your first try has gone through. Look under Orders in your account before you order again.";
      return { errors, values: { ...values, key: "used" } };
    } else Object.assign(errors, mistakes(e, ["business", "gstin", "address"], "We can't tell if your order was saved. Press Place order again: you won't get it twice."));
    return { errors, values };
  }
  await loadAccount();
  return done(order.orderNumber);
}

export async function cancelOrder(_: FormState, form: FormData): Promise<FormState> {
  const reason = text(form, "reason");
  if (!CANCEL_REASONS.includes(reason)) return { errors: { form: "Pick a reason." }, values: {} };
  let result = done("cancelled");
  try {
    await api("POST", `/account/orders/${encodeURIComponent(text(form, "number"))}/cancel`, { reason });
  } catch (e) {
    result = { errors: mistakes(e, []), values: {} };
  }
  await loadAccount();
  return result;
}
