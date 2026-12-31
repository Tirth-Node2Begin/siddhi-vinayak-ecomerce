"use client";

import { BadgeIndianRupee, Building2, Camera, Check, KeyRound, Pencil, Phone, Plus, Trash2, UserRound } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";

import { changePassword, type FormState, saveProfile } from "@/lib/actions";
import type { Account } from "@/lib/auth";

import { Panel } from "./account-parts";
import { Avatar } from "./avatar";
import { Field, Password, submitWith } from "./field";

/** Crops to a centred square and shrinks it, so what gets uploaded is a few kilobytes. */
async function shrink(file: File) {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = Object.assign(document.createElement("canvas"), { width: 224, height: 224 });
  canvas.getContext("2d")!.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 224, 224);
  return canvas.toDataURL("image/jpeg", 0.82);
}

function Result({ state }: { state: FormState }) {
  return (
    <p role="status" className={`flex items-center gap-2 text-[15px] ${state?.ok ? "" : "text-red-400"}`}>
      {state?.ok && <Check size={18} strokeWidth={2.5} />}
      {state?.ok ?? state?.errors.form}
    </p>
  );
}

/** The profile, and the form in its place while editing. The address bar decides (?edit=1), so links and the back button work. */
export function ProfileCard({ user, hasAddress }: { user: Account; hasAddress: boolean }) {
  const editing = useSearchParams().get("edit") === "1";
  const [saved, setSaved] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const was = useRef(editing);

  // The button that was pressed is gone after the swap, so keyboard and screen reader users are moved along.
  useEffect(() => {
    if (was.current !== editing) box.current?.focus({ preventScroll: true });
    was.current = editing;
  }, [editing]);

  const edit = () => {
    setSaved(false);
    window.history.pushState(null, "", "/account?edit=1");
  };
  const close = (done: boolean) => {
    setSaved(done);
    window.history.replaceState(null, "", "/account");
  };

  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      <AnimatePresence initial={false} mode="wait">
        <m.div key={editing ? "edit" : "read"} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2, ease: [0.2, 0, 0, 1] }}>
          {editing ? <EditProfile user={user} close={close} /> : <Identity user={user} hasAddress={hasAddress} saved={saved} edit={edit} />}
        </m.div>
      </AnimatePresence>
    </div>
  );
}

function Identity({ user, hasAddress, saved, edit }: { user: Account; hasAddress: boolean; saved: boolean; edit: () => void }) {
  const steps = [
    { label: "Mobile", done: Boolean(user.mobile) },
    { label: "Address", done: hasAddress, href: "/account/addresses" },
    { label: "GSTIN", done: Boolean(user.gstin) },
    { label: "Photo", done: Boolean(user.photo) },
  ];
  const left = steps.filter((s) => !s.done);

  return (
    <section aria-label="Your details" className="rounded-band border border-line bg-panel">
      <div className="flex flex-wrap items-center gap-x-7 gap-y-5 p-5 min-[960px]:p-7">
        <Avatar name={user.name} photo={user.photo} className="size-20 text-2xl sm:size-28 sm:text-4xl" />
        <div className="min-w-0 flex-1 basis-[180px]">
          <h2 className="text-2xl leading-tight font-bold tracking-[-0.035em] break-words sm:text-[28px]">{user.name}</h2>
          {user.business && <p className="mt-1 text-ink-2">{user.business}</p>}
        </div>
        <button type="button" onClick={edit} className="pill max-sm:w-full">
          <Pencil size={16} strokeWidth={2} />
          Edit profile
        </button>
        <dl className="grid w-full gap-x-10 gap-y-4 border-t border-line pt-5 sm:grid-cols-[auto_auto_auto] sm:justify-start">
          {[
            ["Email", user.email],
            ["Mobile", user.mobile?.replace(/^\+91(\d{5})/, "+91 $1 ")],
            ["GSTIN", user.gstin],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="caps">{k}</dt>
              <dd className={`mt-1 font-medium break-words ${v ? "" : "text-ink-3"}`}>{v || "Not added"}</dd>
            </div>
          ))}
        </dl>
      </div>
      {saved && (
        <p role="status" className="flex items-center gap-2.5 border-t border-line px-5 py-4 font-medium text-green min-[960px]:px-7">
          <Check size={18} strokeWidth={2.5} />
          Profile saved
        </p>
      )}
      {left.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-line p-5 min-[960px]:px-7">
          <div className="min-w-[180px] flex-1">
            <p className="text-[15px] text-ink-2">
              <span className="font-semibold text-ink">
                {steps.length - left.length} of {steps.length}
              </span>{" "}
              details added
            </p>
            <div aria-hidden className="mt-2.5 grid max-w-[260px] grid-cols-4 gap-1">
              {steps.map((s, i) => (
                <span key={s.label} className={`h-1 rounded-full ${i < steps.length - left.length ? "bg-ink" : "bg-line"}`} />
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {left.map((s) =>
              s.href ? (
                <Link key={s.label} href={s.href} className="pill">
                  <Plus size={16} strokeWidth={2} />
                  {s.label}
                </Link>
              ) : (
                <button key={s.label} type="button" onClick={edit} className="pill">
                  <Plus size={16} strokeWidth={2} />
                  {s.label}
                </button>
              ),
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function EditProfile({ user, close }: { user: Account; close: (done: boolean) => void }) {
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const result = await saveProfile(prev, form);
    if (result?.ok) close(true);
    return result;
  }, null);
  const [photo, setPhoto] = useState(user.photo);
  const [photoError, setPhotoError] = useState("");

  return (
    <Panel title="Edit profile" icon={Pencil} note={`You log in with ${user.email}`}>
      <form onSubmit={submitWith(action)} className="grid gap-3.5 sm:grid-cols-2">
        <input type="hidden" name="photo" value={photo} />
        <div className="flex flex-wrap items-center gap-5 rounded-card border border-line bg-card p-4 sm:col-span-2">
          <Avatar name={user.name} photo={photo} className="size-20 text-2xl" />
          <div>
            <div className="flex flex-wrap gap-2">
              <label className="pill cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-ink">
                <Camera size={16} strokeWidth={2} />
                {photo ? "Change photo" : "Add a photo"}
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = ""; // So picking the same file again still counts.
                    if (!file) return;
                    try {
                      setPhoto(await shrink(file));
                      setPhotoError("");
                    } catch {
                      setPhotoError("That file isn't a picture we can read. Try a JPG or PNG.");
                    }
                  }}
                />
              </label>
              {photo && (
                <button type="button" onClick={() => setPhoto("")} className="pill">
                  <Trash2 size={16} strokeWidth={2} />
                  Remove
                </button>
              )}
            </div>
            <p role="alert" className="mt-2 text-sm text-red-400 empty:hidden">
              {photoError}
            </p>
          </div>
        </div>
        <Field name="name" label="Full name" icon={UserRound} autoComplete="name" defaultValue={user.name} state={state} />
        <Field name="mobile" label="Mobile number" icon={Phone} type="tel" inputMode="numeric" autoComplete="tel-national" defaultValue={user.mobile?.replace("+91", "")} state={state} />
        <Field name="business" label="Business name" icon={Building2} autoComplete="organization" required={false} defaultValue={user.business} state={state} hint="Optional" />
        <Field name="gstin" label="GSTIN" icon={BadgeIndianRupee} maxLength={15} required={false} autoCapitalize="characters" spellCheck={false} style={{ textTransform: "uppercase" }} defaultValue={user.gstin} state={state} hint="Optional. Filled in for you at checkout." />
        <div className="mt-2 flex flex-wrap items-center justify-end gap-2 sm:col-span-2">
          <div className="mr-auto">
            <Result state={state} />
          </div>
          <button type="button" onClick={() => close(false)} className="pill min-h-12 px-6">
            Cancel
          </button>
          <button type="submit" disabled={pending} className="btn btn-red min-w-36 rounded-full disabled:opacity-60">
            {pending ? "Saving" : "Save profile"}
          </button>
        </div>
      </form>
    </Panel>
  );
}

const STRENGTH = ["Too short", "Weak", "Fair", "Strong", "Very strong"];
/** 0 to 4: long enough, longer still, and how many kinds of characters are mixed. Advice only; the rule is 8 characters. */
function strength(v: string) {
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^a-zA-Z\d]/].filter((r) => r.test(v)).length;
  return v.length < 8 ? 0 : 1 + Number(v.length >= 12) + Number(kinds >= 2) + Number(kinds >= 3);
}

export function PasswordForm({ fixed }: { fixed: boolean }) {
  const [next, setNext] = useState("");
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const result = await changePassword(prev, form);
    setNext(""); // React empties the boxes after every submit.
    return result;
  }, null);
  const score = strength(next);

  if (fixed) return <Panel title="Password" icon={KeyRound} note="This account's password is set in the server's .env file. Change it there and restart the site." />;
  return (
    <Panel title="Password" icon={KeyRound} note="Changing it logs out every other phone and computer.">
      <form action={action} onInput={(e) => setNext(String(new FormData(e.currentTarget).get("password")))} className="grid gap-3.5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Password name="current" label="Current password" autoComplete="current-password" rule={(v) => (v ? undefined : "Enter your current password.")} state={state} />
        </div>
        <Password label="New password" autoComplete="new-password" minLength={8} maxLength={200} state={state} />
        <Password name="again" label="New password again" autoComplete="new-password" maxLength={200} rule={(v, form) => (v === new FormData(form!).get("password") ? undefined : "The two passwords don't match.")} state={state} />
        <div className="sm:col-span-2">
          <div aria-hidden className="grid grid-cols-4 gap-1.5">
            {[1, 2, 3, 4].map((n) => (
              <span key={n} className={`h-1 rounded-full transition-colors duration-300 ${score >= n ? (score > 2 ? "bg-green" : "bg-ink") : "bg-line"}`} />
            ))}
          </div>
          <p aria-live="polite" className="mt-2 text-sm text-ink-2">
            {next ? STRENGTH[score] : "At least 8 characters. Longer is stronger."}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4 sm:col-span-2">
          <Result state={state} />
          <button type="submit" disabled={pending} className="btn btn-red ml-auto rounded-full px-7 disabled:opacity-60">
            {pending ? "One moment" : "Change password"}
          </button>
        </div>
      </form>
    </Panel>
  );
}
