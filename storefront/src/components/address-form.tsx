"use client";

import { Building2, ChevronDown, MapPin, Phone, Tag, UserRound } from "lucide-react";
import { useActionState } from "react";

import { STATES } from "@/data/states";
import { type FormState, saveAddress } from "@/lib/actions";
import type { Address } from "@/lib/orders";

import { Dialog } from "./dialog";
import { Field, submitWith } from "./field";

export type Person = { name: string; mobile: string };

/** `address` is the one being edited, "new", or null when closed. */
export function AddressDialog({ address, person, onClose, onSaved }: { address: Address | "new" | null; person: Person; onClose: () => void; onSaved?: (id: number) => void }) {
  return (
    <Dialog open={address !== null} onClose={onClose} title={address === "new" ? "New address" : "Edit address"} className="m-auto max-h-[calc(100dvh-24px)] w-[min(620px,calc(100vw-24px))]">
      {address && (
        <AddressForm
          address={address === "new" ? undefined : address}
          person={person}
          onSaved={(id) => {
            onSaved?.(id);
            onClose();
          }}
        />
      )}
    </Dialog>
  );
}

function AddressForm({ address: a, person, onSaved }: { address?: Address; person: Person; onSaved: (id: number) => void }) {
  const [state, action, pending] = useActionState(async (prev: FormState, form: FormData) => {
    const result = await saveAddress(prev, form);
    if (result?.ok) onSaved(Number(result.ok));
    return result;
  }, null);

  return (
    <form onSubmit={submitWith(action)} className="grid gap-3.5 overflow-y-auto px-6 pt-1 pb-6 sm:grid-cols-2">
      {a && <input type="hidden" name="id" value={a.id} />}
      <Field name="name" label="Who receives it" icon={UserRound} autoComplete="name" defaultValue={a?.name ?? person.name} state={state} />
      <Field name="mobile" label="Their mobile number" icon={Phone} type="tel" inputMode="numeric" autoComplete="tel-national" defaultValue={(a?.mobile ?? person.mobile).replace("+91", "")} state={state} />
      <div className="sm:col-span-2">
        <Field name="line" label="Building, street and area" icon={MapPin} autoComplete="street-address" maxLength={300} defaultValue={a?.line} state={state} />
      </div>
      <Field name="pincode" label="Pincode" icon={MapPin} inputMode="numeric" autoComplete="postal-code" maxLength={7} defaultValue={a?.pincode} state={state} />
      <Field name="city" label="City or town" icon={Building2} autoComplete="address-level2" defaultValue={a?.city} state={state} />
      <label className="relative block rounded-2xl border border-line-strong bg-panel transition-colors focus-within:border-ink">
        <span className="pointer-events-none absolute top-2.5 left-4 text-xs text-ink-3">State</span>
        <select name="state" autoComplete="address-level1" defaultValue={a?.state ?? "Gujarat"} className="h-[60px] w-full appearance-none rounded-2xl bg-transparent pt-5 pr-10 pl-4 outline-none *:bg-card">
          {STATES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <ChevronDown size={18} strokeWidth={1.75} aria-hidden className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-ink-2" />
      </label>
      <Field name="label" label="Label, e.g. Factory" icon={Tag} maxLength={30} required={false} defaultValue={a?.label} state={state} />
      {!a?.is_default && (
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] sm:col-span-2">
          <input type="checkbox" name="default" className="size-5 accent-red-600" />
          Use this one by default
        </label>
      )}
      <button type="submit" disabled={pending} className="btn btn-red min-h-14 rounded-2xl text-base disabled:opacity-60 sm:col-span-2">
        {pending ? "One moment" : "Save address"}
      </button>
    </form>
  );
}

export function AddressLines({ a }: { a: Omit<Address, "id" | "is_default"> }) {
  return (
    <address className="text-[15px] leading-relaxed text-ink-2 not-italic">
      {a.name}
      <br />
      {a.line}
      <br />
      {a.city}, {a.state} {a.pincode}
      <br />
      {a.mobile.replace(/^\+91(\d{5})/, "+91 $1 ")}
    </address>
  );
}
