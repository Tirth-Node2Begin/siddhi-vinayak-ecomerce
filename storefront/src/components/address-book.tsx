"use client";

import { ArrowRight, House, MapPin, Plus, Trash2 } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import Link from "next/link";
import { useState, useTransition } from "react";

import { removeAddress, setDefaultAddress } from "@/lib/actions";
import type { Address } from "@/lib/orders";

import { Badge, Panel } from "./account-parts";
import { AddressDialog, AddressLines, type Person } from "./address-form";
import { Dialog } from "./dialog";
import { Mistake } from "./field";
import { useAccount } from "./logged-in";

function AddressCard({ a, children }: { a: Address; children?: React.ReactNode }) {
  return (
    <div className="flex h-full flex-col rounded-card border border-line bg-card p-5">
      <div className="mb-3 flex min-h-7 items-center justify-between gap-3">
        <h3 className="flex min-w-0 items-center gap-2 font-bold tracking-tight">
          <MapPin size={17} strokeWidth={1.75} aria-hidden className="flex-none text-ink-3" />
          <span className="truncate">{a.label}</span>
        </h3>
        {a.isDefault ? <Badge tone="good">Default</Badge> : null}
      </div>
      <AddressLines a={a} />
      {children && <div className="mt-auto flex flex-wrap gap-2 pt-5">{children}</div>}
    </div>
  );
}

function AddCard({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex size-full min-h-[200px] flex-col items-center justify-center gap-3 rounded-card border border-dashed border-line-strong font-semibold text-ink-2 transition-colors hover:border-ink hover:bg-raised hover:text-ink">
      <Plus size={24} strokeWidth={1.75} />
      {label}
    </button>
  );
}

/** On the profile: where orders go, without leaving the page to add one. */
export function DefaultAddress({ address, total, person }: { address?: Address; total: number; person: Person }) {
  const [editing, setEditing] = useState<Address | "new" | null>(null);
  return (
    <Panel
      title="Default address"
      icon={MapPin}
      actions={
        address && (
          <>
            <button type="button" onClick={() => setEditing("new")} className="pill">
              <Plus size={16} strokeWidth={2} />
              Add
            </button>
            <Link href="/account/addresses" className="pill">
              {total > 1 ? `All ${total}` : "Manage"}
              <ArrowRight size={16} strokeWidth={2} />
            </Link>
          </>
        )
      }
    >
      <div className="flex-1">
        {address ? (
          <AddressCard a={address}>
            <button type="button" aria-label={`Edit ${address.label}`} onClick={() => setEditing(address)} className="pill px-4">
              Edit
            </button>
          </AddressCard>
        ) : (
          <AddCard label="Add your first address" onClick={() => setEditing("new")} />
        )}
      </div>
      <AddressDialog address={editing} person={person} onClose={() => setEditing(null)} />
    </Panel>
  );
}

export function AddressBook() {
  const { user, addresses } = useAccount();
  const person: Person = { name: user.name, mobile: user.mobile };
  const [editing, setEditing] = useState<Address | "new" | null>(null);
  const [removing, setRemoving] = useState<Address | null>(null);
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState<string>();

  return (
    <>
      <Panel
        title={`${addresses.length} saved`}
        icon={House}
        note="Checkout picks the default one. You can choose another there."
        actions={
          <button type="button" onClick={() => setEditing("new")} className="pill pill-on">
            <Plus size={16} strokeWidth={2} />
            Add address
          </button>
        }
      >
        <Mistake role="alert" box text={problem} className="mb-4" />
        <ul className="grid gap-3 sm:grid-cols-2 min-[1240px]:grid-cols-3">
          <AnimatePresence initial={false} mode="popLayout">
            {addresses.map((a) => (
              <m.li key={a.id} layout exit={{ opacity: 0, scale: 0.94 }} transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
                <AddressCard a={a}>
                  <button type="button" aria-label={`Edit ${a.label}`} onClick={() => setEditing(a)} className="pill px-4">
                    Edit
                  </button>
                  {!a.isDefault && (
                    <button type="button" disabled={pending} onClick={() => start(async () => setProblem(await setDefaultAddress(a.id)))} className="pill px-4 disabled:opacity-50">
                      Make default
                    </button>
                  )}
                  <button type="button" aria-label={`Remove ${a.label}`} title="Remove" onClick={() => setRemoving(a)} className="pill w-11 px-0 text-ink-2 hover:text-red-700">
                    <Trash2 size={16} strokeWidth={2} />
                  </button>
                </AddressCard>
              </m.li>
            ))}
            <m.li key="new" layout transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
              <AddCard label={addresses.length ? "Add another address" : "Add your first address"} onClick={() => setEditing("new")} />
            </m.li>
          </AnimatePresence>
        </ul>
      </Panel>

      <AddressDialog address={editing} person={person} onClose={() => setEditing(null)} />
      <Dialog open={removing !== null} onClose={() => setRemoving(null)} title={`Remove ${removing?.label ?? "address"}?`} className="m-auto w-[min(420px,calc(100vw-24px))]">
        <div className="px-6 pb-6">
          <p className="text-ink-2">Orders already placed keep this address.</p>
          <div className="mt-6 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setRemoving(null)} className="btn rounded-full border border-line-strong hover:bg-raised">
              Keep it
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setProblem(await removeAddress(removing!.id));
                  setRemoving(null);
                })
              }
              className="btn btn-red rounded-full disabled:opacity-60"
            >
              Remove
            </button>
          </div>
        </div>
      </Dialog>
    </>
  );
}
