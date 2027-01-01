"use client";

import { Check, CircleAlert, Eye, EyeOff, Lock, type LucideIcon } from "lucide-react";
import { startTransition, useState } from "react";

import type { FormState } from "@/lib/actions";
import { RULES } from "@/lib/validate";

/** Says what is wrong with a value, or nothing. The form is there for rules that look at another box. */
type Rule = (value: string, form: HTMLFormElement | null) => string | undefined;

/** React resets a <form action> after every submit, which silently unticks switches and radios that still look on. This doesn't. */
export const submitWith = (action: (form: FormData) => void) => (e: React.FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  const form = new FormData(e.currentTarget);
  startTransition(() => action(form));
};

/**
 * Something is wrong. On a red and white page red text alone says nothing, so there is always the sign beside it. `box` is for a whole form.
 * With a role, this and `Done` stay on the page without text too: screen readers only announce what changes in a place they already know.
 */
export function Mistake({ text, box, className = "", ...props }: { text?: string; box?: boolean } & React.ComponentProps<"p">) {
  return (
    <p className={`flex items-start gap-2 font-medium text-red-700 empty:sr-only ${box ? "rounded-control border-2 border-red-600 bg-white px-4 py-3 text-[15px]" : "text-sm"} ${className}`} {...props}>
      {text && <CircleAlert size={box ? 20 : 17} strokeWidth={2} aria-hidden className="mt-px flex-none" />}
      {text}
    </p>
  );
}

/** It worked. Quiet and without an edge, so nobody takes it for a mistake. */
export function Done({ text, className = "" }: { text?: string; className?: string }) {
  return (
    <p role="status" className={`flex items-center gap-2.5 rounded-control bg-raised px-4 py-3 text-[15px] font-medium empty:sr-only ${className}`}>
      {text && <Check size={18} strokeWidth={2.5} aria-hidden className="flex-none" />}
      {text}
    </p>
  );
}

/**
 * The label sits inside the box and moves up once there is something in it.
 * Mistakes show under the box: on leaving it, on submit, and from then on while typing until it's right.
 * With `rows` it is a box for several lines.
 */
export function Field({ name, label, icon: Icon, state, hint, defaultValue, children, rule = RULES[name], rows, ...input }: { name: string; label: string; icon: LucideIcon; state: FormState; hint?: string; children?: React.ReactNode; rule?: Rule; rows?: number } & React.ComponentProps<"input">) {
  // What this box found itself. It gives way as soon as the server has answered again.
  const [own, setOwn] = useState<{ after: FormState; text: string }>();
  const error = own?.after === state ? own.text : state?.errors[name];
  // Everything used below works the same on both, so one set of types is enough.
  const Box = (rows ? "textarea" : "input") as "input";
  const check = (box: HTMLInputElement) => {
    const value = box.value.trim();
    box.setCustomValidity(value ? (rule?.(value, box.form) ?? "") : box.required ? (rule?.("", box.form) ?? "Fill this in.") : "");
    setOwn({ after: state, text: box.validationMessage });
  };
  return (
    <div>
      <div className={`relative rounded-2xl border bg-card transition-[border-color,box-shadow] focus-within:border-ink focus-within:shadow-[inset_0_0_0_1px_var(--color-ink)] ${error ? "border-red-600 shadow-[inset_0_0_0_1px_var(--color-red-600)]" : "border-line-strong"}`}>
        <Icon size={20} strokeWidth={1.75} aria-hidden className={`pointer-events-none absolute left-4 text-ink-3 ${rows ? "top-5" : "top-1/2 -translate-y-1/2"}`} />
        <Box
          {...(rows && { rows })}
          id={name}
          name={name}
          required
          placeholder=" "
          defaultValue={state?.values[name] ?? defaultValue}
          onInput={(e) => {
            const box = e.currentTarget;
            if (box.inputMode === "numeric" && /[^\d+ -]/.test(box.value)) box.value = box.value.replace(/[^\d+ -]/g, "");
            if (error) check(box);
            else box.setCustomValidity("");
          }}
          onBlur={(e) => e.currentTarget.value && check(e.currentTarget)}
          onInvalid={(e) => {
            // Our own message under the box instead of the browser's bubble.
            e.preventDefault();
            check(e.currentTarget);
            if (e.currentTarget.form?.querySelector(":is(input, textarea):invalid") === e.currentTarget) e.currentTarget.focus();
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${name}-note` : undefined}
          // The clear top border keeps long text from scrolling under the label.
          className={`peer block w-full rounded-2xl bg-transparent pl-12 text-base outline-none! ${rows ? "resize-none border-t-[28px] border-transparent pb-4 [scrollbar-color:var(--color-line-strong)_transparent] [scrollbar-width:thin]" : "h-[60px] pt-5"} ${children ? "pr-14" : "pr-4"}`}
          {...input}
        />
        <label
          htmlFor={name}
          className="pointer-events-none absolute top-2.5 left-12 text-xs text-ink-3 transition-all peer-placeholder-shown:top-[18px] peer-placeholder-shown:text-base peer-focus:top-2.5 peer-focus:text-xs"
        >
          {label}
        </label>
        {children}
      </div>
      {error ? (
        <Mistake id={`${name}-note`} text={error} className="mt-1.5 px-1" />
      ) : (
        hint && (
          <p id={`${name}-note`} className="mt-1.5 px-1 text-sm text-ink-3">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

export function Password({ state, name = "password", label = "Password", ...props }: { state: FormState; name?: string; label?: string; hint?: string; rule?: Rule } & React.ComponentProps<"input">) {
  const [show, setShow] = useState(false);
  return (
    <Field name={name} label={label} icon={Lock} state={state} type={show ? "text" : "password"} {...props}>
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute top-1/2 right-2 grid size-11 -translate-y-1/2 place-items-center rounded-control text-ink-2 hover:text-ink">
        {show ? <EyeOff size={20} strokeWidth={1.75} /> : <Eye size={20} strokeWidth={1.75} />}
      </button>
    </Field>
  );
}
