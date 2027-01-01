"use client";

import { Mail, MessageSquare, Phone, UserRound } from "lucide-react";
import { useActionState } from "react";

import type { FormState } from "@/lib/actions";
import { type About, sendEnquiry } from "@/lib/enquiry";

import { Done, Field, Mistake } from "./field";

/**
 * The contact page's form, and with `about` the request for a quote on a product page.
 * React empties the boxes once the message is sent. After a mistake they get their text back from `state.values`.
 */
export function ContactForm({ about, message = "What do you need?", send = "Send message", className = "mt-auto pt-12" }: { about?: About; message?: string; send?: string; className?: string }) {
  const [state, action, pending] = useActionState((_: FormState, form: FormData) => sendEnquiry(form, about), null);
  return (
    <form action={action} className={`grid items-start gap-3.5 sm:grid-cols-2 ${className}`}>
      <Field name="name" label="Full name" icon={UserRound} autoComplete="name" maxLength={80} state={state} />
      <Field name="mobile" label="Mobile number" icon={Phone} type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={16} state={state} />
      <div className="sm:col-span-2">
        <Field name="email" label="Email (optional)" icon={Mail} type="email" autoComplete="email" maxLength={200} required={false} state={state} />
      </div>
      <div className="sm:col-span-2">
        <Field name="message" label={message} icon={MessageSquare} rows={about ? 4 : 6} maxLength={2000} state={state} />
      </div>
      <Mistake role="alert" box text={state?.errors.form} className="sm:col-span-2" />
      <Done text={state?.ok} className="sm:col-span-2" />
      <button type="submit" disabled={pending} className="btn btn-red min-h-14 rounded-2xl text-base disabled:opacity-60 sm:col-span-2">
        {pending ? "Sending" : send}
      </button>
    </form>
  );
}
