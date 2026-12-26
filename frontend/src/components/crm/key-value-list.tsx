import type { ReactNode } from "react";

/** Names on the left, values on the right. A row without a value (null or "") is left out. */
export function KeyValueList({ rows }: { rows: [name: string, value: ReactNode][] }) {
  return (
    <dl className="flex flex-col gap-2.5 text-sm">
      {rows.map(
        ([name, value]) =>
          value && (
            <div key={name} className="flex justify-between gap-4">
              <dt className="shrink-0 text-text-secondary">{name}</dt>
              <dd className="min-w-0 text-right wrap-anywhere">{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}
