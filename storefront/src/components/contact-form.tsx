"use client";

import { Check, Mail, MessageSquare, Phone, UserRound } from "lucide-react";
import { useActionState } from "react";

import { sendMessage } from "@/lib/actions";

import { Field } from "./field";

/** React empties the boxes once the message is sent. After a mistake they get their text back from `state.values`. */
export function ContactForm() {
  const [state, action, pending] = useActionState(sendMessage, null);
  return (
    <form action={action} className="mt-auto grid items-start gap-3.5 pt-12 sm:grid-cols-2">
      <Field name="name" label="Full name" icon={UserRound} autoComplete="name" maxLength={80} state={state} />
      <Field name="mobile" label="Mobile number" icon={Phone} type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={16} state={state} />
      <div className="sm:col-span-2">
        <Field name="email" label="Email (optional)" icon={Mail} type="email" autoComplete="email" maxLength={200} required={false} state={state} />
      </div>
      <div className="sm:col-span-2">
        <Field name="message" label="What do you need?" icon={MessageSquare} rows={6} maxLength={1000} state={state} />
      </div>
      <p role="alert" className="rounded-control border border-red-400/40 bg-red-600/15 px-4 py-3 text-[15px] text-red-400 empty:hidden sm:col-span-2">
        {state?.errors.form}
      </p>
      <p role="status" className="flex items-center gap-2.5 rounded-control bg-green-tint px-4 py-3 text-[15px] font-medium text-green empty:hidden sm:col-span-2">
        {state?.ok && <Check size={18} strokeWidth={2.5} aria-hidden />}
        {state?.ok}
      </p>
      <button type="submit" disabled={pending} className="btn btn-red min-h-14 rounded-2xl text-base disabled:opacity-60 sm:col-span-2">
        {pending ? "Sending" : "Send message"}
      </button>
    </form>
  );
}
