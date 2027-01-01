import { Check, type LucideIcon, X } from "lucide-react";

import { type Status, statusLabel } from "@/lib/order-status";

/** The card every account section is built from: icon and title, a line of help, and its buttons on the right. */
export function Panel({ title, icon: Icon, note, actions, children }: { title: string; icon: LucideIcon; note?: string; actions?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-band border border-line bg-panel p-5 min-[960px]:p-7">
      <header className={`mb-5 flex flex-wrap justify-between gap-4 last:mb-0 ${note ? "items-start" : "items-center"}`}>
        <div>
          <h2 className="flex items-center gap-2.5 text-lg font-bold tracking-tight">
            <Icon size={19} strokeWidth={1.75} aria-hidden className="flex-none text-ink-3" />
            {title}
          </h2>
          {note && <p className="mt-1.5 max-w-[60ch] text-[15px] text-ink-2">{note}</p>}
        </div>
        {actions && <div className="flex max-w-full flex-wrap items-center gap-2">{actions}</div>}
      </header>
      {children}
    </section>
  );
}

/** All red, so each tone has a ground and a sign of its own. */
const TONES = {
  good: { look: "bg-red-800 text-white", sign: <Check size={14} strokeWidth={3} aria-hidden /> },
  live: { look: "bg-raised text-red-700", sign: <span aria-hidden className="size-2 rounded-full bg-current" /> },
  off: { look: "border border-line-strong bg-white text-ink-2", sign: <X size={14} strokeWidth={2.5} aria-hidden /> },
};

export function Badge({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) {
  return (
    <span className={`inline-flex h-7 flex-none items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold tracking-normal whitespace-nowrap ${TONES[tone].look}`}>
      {TONES[tone].sign}
      {children}
    </span>
  );
}

export const StatusBadge = ({ status }: { status: Status }) => <Badge tone={status === "delivered" ? "good" : status === "cancelled" ? "off" : "live"}>{statusLabel(status)}</Badge>;

/** Name on the left, value on the right. Rows without a value are left out. */
export function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="grid gap-3 rounded-card border border-line bg-card p-4">
      {rows.map(
        ([k, v]) =>
          v && (
            <div key={k} className="flex items-baseline justify-between gap-5">
              <dt className="caps flex-none">{k}</dt>
              <dd className="min-w-0 text-right text-[15px] font-medium break-words">{v}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="grid justify-items-center gap-5 rounded-card border border-line bg-card px-6 py-14 text-center">
      <p className="max-w-[30ch] text-xl leading-snug font-bold tracking-tight">{title}</p>
      {children}
    </div>
  );
}
