"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/cn";
import type { ProductSpec } from "@/shared/types/catalog";

const VISIBLE = 8;

/** Two-column spec table; long tables show 8 rows and a "Show all" button. */
export function SpecTable({ specs }: { specs: ProductSpec[] }) {
  const [all, setAll] = useState(false);
  const rows = all ? specs : specs.slice(0, VISIBLE);
  return (
    <div>
      <table className="w-full border-collapse text-[15px]">
        <caption className="sr-only">Specifications</caption>
        <tbody>
          {rows.map((s, i) => (
            <tr key={s.name} className={cn("border-b border-border-soft", i % 2 === 0 && "bg-grey-25")}>
              <th scope="row" className="w-[42%] px-4 py-3 text-left align-top font-semibold text-grey-600">
                {s.name}
              </th>
              <td className="px-4 py-3 align-top text-grey-900 tabular">{s.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {specs.length > VISIBLE && (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          aria-expanded={all}
          className="mt-3 inline-flex items-center gap-1.5 text-[15px] font-bold text-grey-900 underline underline-offset-2"
        >
          {all ? "Show fewer" : `Show all specifications (${specs.length})`}
          <ChevronDown className={cn("size-4 transition-transform", all && "rotate-180")} strokeWidth={2} aria-hidden />
        </button>
      )}
    </div>
  );
}
