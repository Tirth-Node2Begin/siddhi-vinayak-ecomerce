import Link from "next/link";
import type { ActivityEntry } from "@/lib/crm-api";
import { recordHref, recordText } from "./activity-text";

/** What an entry is about, as a link when this person may open it. */
export function ActivityRecord({ record }: { record: ActivityEntry["record"] }) {
  const { kind, label } = recordText(record);
  const href = recordHref(record);
  return (
    <span className="wrap-anywhere text-text-secondary">
      {kind}{" "}
      {href ? (
        <Link
          href={href}
          className="-mx-1 -my-2 inline-block rounded-field px-1 py-2 font-semibold text-text transition hover:bg-bg-muted pointer-coarse:-my-3 pointer-coarse:py-3"
        >
          {label}
        </Link>
      ) : (
        label && <span className="text-text">{label}</span>
      )}
    </span>
  );
}
