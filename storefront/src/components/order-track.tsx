import { Check, X, Zap } from "lucide-react";
import * as m from "motion/react-m";

import { type Status, stepOf, STEPS } from "@/lib/order-status";

/** Dates come in as text because they are worded on the server. */
export type Stamp = { status: Status; day: string; time: string; note?: string };

/** The order as a power line: charged up to the current stage. Side by side on desktop, top to bottom on phones. */
export function OrderTrack({ status, stamps }: { status: Status; stamps: Stamp[] }) {
  const cancelled = stamps.find((s) => s.status === "cancelled");
  const reached = cancelled ? stamps.length - 2 : stepOf(status);
  const share = reached / (STEPS.length - 1);

  return (
    <div>
      <ol className="relative grid gap-7 md:grid-cols-5 md:gap-4">
        <li aria-hidden className="absolute top-5 bottom-10 left-[19px] w-0.5 bg-line md:hidden">
          <m.span initial={{ scaleY: 0 }} animate={{ scaleY: share }} transition={{ duration: 1, ease: [0.2, 0, 0, 1], delay: 0.2 }} className="block h-full origin-top bg-red-600" />
        </li>
        <li aria-hidden className="absolute top-[19px] left-5 h-0.5 bg-line max-md:hidden" style={{ width: "calc(80% + 3px)" }}>
          <m.span initial={{ scaleX: 0 }} animate={{ scaleX: share }} transition={{ duration: 1, ease: [0.2, 0, 0, 1], delay: 0.2 }} className="block h-full origin-left bg-red-600" />
        </li>
        {STEPS.map((s, i) => {
          const stamp = stamps.find((x) => x.status === s.id);
          const now = i === reached && !cancelled;
          return (
            <li key={s.id} aria-current={now ? "step" : undefined} className="relative grid grid-cols-[40px_1fr] gap-x-4 md:block">
              <span className={`grid size-10 place-items-center rounded-full ${i <= reached ? "bg-red-600 text-white" : "border-2 border-line-strong bg-card"}`}>
                {now && status !== "delivered" ? <Zap size={18} fill="currentColor" strokeWidth={0} /> : i <= reached && <Check size={18} strokeWidth={2.5} />}
              </span>
              <div className="pt-1.5 md:pt-4 md:pr-3">
                <p className={`font-bold tracking-tight ${i <= reached ? "" : "text-ink-3"}`}>{s.label}</p>
                {stamp && (
                  <p className="mt-0.5 text-sm text-ink-2">
                    {stamp.day}, {stamp.time}
                  </p>
                )}
                {(now || stamp?.note) && <p className="mt-1.5 text-sm leading-relaxed break-words text-ink-2">{stamp?.note ?? s.text}</p>}
              </div>
            </li>
          );
        })}
      </ol>
      {cancelled && (
        <p className="mt-7 flex items-start gap-3 rounded-card border border-line-strong bg-card p-4 text-[15px]">
          <X size={20} strokeWidth={2} className="mt-0.5 flex-none" />
          <span>
            Cancelled on {cancelled.day}, {cancelled.time}
            {cancelled.note && <span className="block text-ink-2">{cancelled.note}</span>}
          </span>
        </p>
      )}
    </div>
  );
}
