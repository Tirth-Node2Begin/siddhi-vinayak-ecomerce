import { daysAgo, formatDaysAgo } from "@/lib/format";

// When the lamp of each number card changes: docs/crm-style.md §7.4

type LampState = { tone: "success" | "warning" | "danger"; text: string };

export const newOrdersLamp = (toConfirm: number): LampState =>
  toConfirm > 0 ? { tone: "warning", text: `${toConfirm} to confirm` } : { tone: "success", text: "All confirmed" };

/** "Oldest packed 3 days ago", red from `redFrom` days on. `since` is null when nothing waits. */
export const waitingLamp = (step: "packed" | "applied", since: string | null, redFrom: number): LampState =>
  since
    ? { tone: daysAgo(since) >= redFrom ? "danger" : "warning", text: `Oldest ${step} ${formatDaysAgo(since)}` }
    : { tone: "success", text: "Nothing waiting" };

export function stockLamp({ low, out }: { low: number; out: number }): LampState {
  if (out > 0) return { tone: "danger", text: `${out} out of stock` };
  if (low > 0) return { tone: "warning", text: `${low} running low` };
  return { tone: "success", text: "All above their level" };
}
