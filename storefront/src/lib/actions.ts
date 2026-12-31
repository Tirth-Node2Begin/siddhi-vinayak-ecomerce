"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { STATES } from "@/data/states";

import * as auth from "./auth";
import { saveMessage } from "./messages";
import { CANCEL_REASONS } from "./order-status";
import * as orders from "./orders";
import { cleanMobile, RULES } from "./validate";

/** `errors` is keyed by field name; "form" is for errors that belong to no single field. `ok` is set when it worked. */
export type FormState = { errors: Record<string, string>; values: Record<string, string>; ok?: string } | null;

const UNAVAILABLE = "Accounts aren't set up on this server yet.";
const LOCKED = "Too many attempts. Try again in 15 minutes.";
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
/** Only paths on this site, so a crafted link can't send someone elsewhere after login. */
const nextPath = (form: FormData) => (/^\/(?![/\\])[\w\-./?=&]*$/.test(text(form, "next")) ? text(form, "next") : "/");

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email");
  const result = await auth.login(email, String(form.get("password") ?? ""));
  if (result === "ok") redirect(nextPath(form));
  return { errors: { form: { wrong: "Email or password is wrong.", locked: LOCKED, unavailable: UNAVAILABLE }[result] }, values: { email } };
}

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const name = text(form, "name");
  const email = text(form, "email").toLowerCase();
  const mobile = cleanMobile(text(form, "mobile"));
  const password = String(form.get("password") ?? "");

  const errors = check({ name, mobile, email, password });
  if (!Object.keys(errors).length) {
    const result = await auth.register(name, `+91${mobile}`, email, password);
    if (result === "ok") redirect(nextPath(form));
    if (result === "taken") errors.email = "This email already has an account. Log in instead.";
    else errors.form = UNAVAILABLE;
  }
  return { errors, values: { name, mobile, email } };
}

export async function logout() {
  await auth.endSession();
  redirect("/");
}

/** The contact form. Anyone can send it, logged in or not. */
export async function sendMessage(_: FormState, form: FormData): Promise<FormState> {
  const values = {
    name: text(form, "name"),
    mobile: cleanMobile(text(form, "mobile")),
    email: text(form, "email").toLowerCase(),
    message: text(form, "message").replace(/\r\n/g, "\n").slice(0, 1000),
  };
  const errors = check(values);
  if (!values.email) delete errors.email; // The mobile number is enough to answer on.
  if (Object.keys(errors).length) return { errors, values };
  try {
    if (saveMessage({ ...values, mobile: `+91${values.mobile}` })) return done("Message sent. We'll get back to you.");
    errors.form = "Too many messages just now. Try again in an hour, or call us.";
  } catch (e) {
    console.error("Contact message not saved:", e);
    errors.form = "Your message couldn't be sent. Try again, or call us.";
  }
  return { errors, values };
}

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const user = await auth.requireUser();
  const values = { name: text(form, "name"), mobile: cleanMobile(text(form, "mobile")), business: text(form, "business").slice(0, 120), gstin: text(form, "gstin").toUpperCase() };
  const errors = check(values);
  const photo = text(form, "photo");
  // The browser shrinks the picture to a small square JPEG before sending it.
  if (photo && (photo.length > 80_000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(photo))) errors.form = "That photo couldn't be used. Try another one.";
  if (Object.keys(errors).length) return { errors, values };
  auth.updateProfile(user.id, { ...values, mobile: `+91${values.mobile}`, photo });
  revalidatePath("/", "layout");
  return done("Profile saved.");
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const user = await auth.requireUser("/account/security");
  if (auth.passwordInEnv(user.email)) return { errors: { form: "This account's password is set in the server's .env file." }, values: {} };
  const password = String(form.get("password") ?? "");
  const errors = check({ password });
  if (password !== form.get("again")) errors.again = "The two passwords don't match.";
  if (!Object.keys(errors).length) {
    const result = await auth.changePassword(user, String(form.get("current") ?? ""), password);
    if (result === "ok") return done("Password changed. Other devices have been logged out.");
    if (result === "locked") errors.form = LOCKED;
    else errors.current = "This isn't your current password.";
  }
  return { errors, values: {} };
}

export async function saveAddress(_: FormState, form: FormData): Promise<FormState> {
  const user = await auth.requireUser("/account/addresses");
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
  if (!STATES.includes(values.state)) errors.state = "Pick a state.";
  if (Object.keys(errors).length) return { errors, values };
  const id = orders.saveAddress(user.id, Number(form.get("id")) || 0, { ...values, mobile: `+91${values.mobile}` }, form.get("default") === "on");
  revalidatePath("/account", "layout");
  revalidatePath("/checkout");
  return done(String(id));
}

export async function setDefaultAddress(id: number) {
  orders.setDefaultAddress((await auth.requireUser()).id, Number(id));
  revalidatePath("/account", "layout");
}

export async function removeAddress(id: number) {
  orders.removeAddress((await auth.requireUser()).id, Number(id));
  revalidatePath("/account", "layout");
}

export async function placeOrder(_: FormState, form: FormData): Promise<FormState> {
  const user = await auth.requireUser("/checkout");
  const wantsGst = form.get("gst") === "on";
  const values = { note: text(form, "note").slice(0, 500), business: text(form, "business").slice(0, 120), gstin: text(form, "gstin").toUpperCase(), gst: wantsGst ? "on" : "" };
  const errors: Record<string, string> = {};
  const items = orders.cleanItems(text(form, "items"));
  const chosen = orders.getAddresses(user.id).find((a) => a.id === Number(form.get("address")));
  if (!items.length) errors.form = "Your cart is empty.";
  if (!chosen) errors.address = "Choose where to deliver.";
  const badGstin = wantsGst && RULES.gstin!(values.gstin);
  if (badGstin) errors.gstin = badGstin;
  const badBusiness = wantsGst && RULES.business!(values.business);
  if (badBusiness) errors.business = badBusiness;
  if (!chosen || Object.keys(errors).length) return { errors, values };

  const { label, name, mobile, line, city, state, pincode } = chosen;
  const number = orders.createOrder(user.id, `${user.id}:${text(form, "key").slice(0, 60)}`, {
    items,
    address: { label, name, mobile, line, city, state, pincode },
    business: wantsGst ? values.business : "",
    gstin: wantsGst ? values.gstin : "",
    note: values.note,
  });
  revalidatePath("/account", "layout");
  return number ? done(number) : { errors: { form: "The order couldn't be saved. Try again." }, values };
}

export async function cancelOrder(_: FormState, form: FormData): Promise<FormState> {
  const user = await auth.requireUser("/account/orders");
  const reason = text(form, "reason");
  if (!CANCEL_REASONS.includes(reason)) return { errors: { form: "Pick a reason." }, values: {} };
  const worked = orders.cancelOrder(user.id, text(form, "number"), reason);
  revalidatePath("/account", "layout");
  return worked ? done("cancelled") : { errors: { form: "This order can't be cancelled any more. Contact us instead." }, values: {} };
}
