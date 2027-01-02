"use client";

import { ArrowRight, Mail, Phone, UserRound } from "lucide-react";
import * as m from "motion/react-m";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import { type FormState, login, register } from "@/lib/actions";
import { loadAccount, useShop } from "@/lib/shop";

import { Field, Mistake, Password } from "./field";

const TABS = [
  { href: "/login", label: "Log in" },
  { href: "/register", label: "Register" },
];

/** Without an answer from the API the form still shows, and says so when it is sent. */
export function LeaveIfLoggedIn() {
  const router = useRouter();
  const { user } = useShop();
  useEffect(() => void loadAccount(), []);
  useEffect(() => {
    if (user) router.replace("/account");
  }, [user, router]);
  return null;
}

export function AuthTabs() {
  const path = usePathname();
  const query = useSearchParams().toString();
  return (
    <nav aria-label="Account" className="grid grid-cols-2 rounded-full border border-line bg-panel p-1">
      {TABS.map((t) => (
        <Link key={t.href} href={query ? `${t.href}?${query}` : t.href} aria-current={path === t.href ? "page" : undefined} className={`relative grid h-12 place-items-center rounded-full text-[15px] font-semibold transition-colors ${path === t.href ? "text-page" : "text-ink-2 hover:text-ink"}`}>
          {path === t.href && <m.span layoutId="auth-marker" transition={{ type: "spring", stiffness: 420, damping: 38 }} className="absolute inset-0 rounded-full bg-ink" />}
          <span className="relative">{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}

function Frame({ title, text, state, submit, pending, action, onReset, children }: { title: string; text: string; state: FormState; submit: string; pending: boolean; action: (form: FormData) => void; onReset?: () => void; children: React.ReactNode }) {
  const next = useSearchParams().get("next");
  return (
    <m.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.2, 0, 0, 1] }}>
      <h1 className="mt-8 text-[clamp(2rem,1.6rem+1.2vw,2.75rem)] leading-tight font-bold tracking-[-0.045em]">{title}</h1>
      <p className="mt-2 text-[17px] text-ink-2">{text}</p>
      <form action={action} onReset={onReset} className="mt-7 grid items-start gap-3.5">
        {next && <input type="hidden" name="next" value={next} />}
        {children}
        <Mistake role="alert" box text={state?.errors.form} />
        <button type="submit" disabled={pending} className="btn btn-red group mt-2 min-h-14 w-full rounded-2xl text-base disabled:opacity-60">
          {pending ? "One moment" : submit}
          <ArrowRight size={18} strokeWidth={2} className="transition-transform group-hover:translate-x-1" />
        </button>
      </form>
    </m.div>
  );
}

export function LoginForm() {
  const [state, action, pending] = useActionState(login, null);
  return (
    <Frame title="Welcome back" text="Log in with your email and password." submit="Log in" {...{ state, action, pending }}>
      <Field name="email" label="Email" icon={Mail} type="email" autoComplete="username" state={state} />
      <Password state={state} autoComplete="current-password" rule={(v) => (v ? undefined : "Enter your password.")} />
    </Frame>
  );
}

export function RegisterForm() {
  const [state, action, pending] = useActionState(register, null);
  const [password, setPassword] = useState("");
  const strength = password.length < 8 ? (password ? 1 : 0) : 2 + Number(password.length >= 12) + Number(/\d/.test(password) && /[^\w\s]|[A-Z]/.test(password));
  const word = ["At least 8 characters", "Too short", "Fine", "Good", "Strong"][strength]!;

  return (
    <Frame title="Create your account" text="It takes less than a minute." submit="Create account" onReset={() => setPassword("")} {...{ state, action, pending }}>
      <div className="grid items-start gap-3.5 sm:grid-cols-2">
        <Field name="name" label="Full name" icon={UserRound} autoComplete="name" minLength={2} maxLength={80} state={state} />
        <Field name="mobile" label="Mobile number" icon={Phone} type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={16} state={state} />
      </div>
      <Field name="email" label="Email" icon={Mail} type="email" autoComplete="email" state={state} />
      <div>
        <Password state={state} autoComplete="new-password" minLength={8} maxLength={200} onChange={(e) => setPassword(e.target.value)} />
        <div className="mt-2.5 flex items-center gap-1.5 px-1">
          {[1, 2, 3, 4].map((n) => (
            <span key={n} className={`h-1 flex-1 rounded-full transition-colors ${n <= strength ? "bg-red-600" : "bg-line"}`} />
          ))}
          <span aria-live="polite" className="w-[150px] text-right text-sm text-ink-3">
            {word}
          </span>
        </div>
      </div>
    </Frame>
  );
}
