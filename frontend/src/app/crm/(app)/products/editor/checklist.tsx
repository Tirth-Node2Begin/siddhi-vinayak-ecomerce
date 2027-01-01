"use client";

import { ArrowRight, Circle, CircleCheck } from "lucide-react";
import { useFormContext, useWatch } from "react-hook-form";
import { usePermissions } from "@/hooks/use-permissions";
import type { ProductForm } from "@/shared/schemas/product";
import { publishChecks } from "./form";

type Check = ReturnType<typeof publishChecks>[number] & {
  /** Leads to what is missing. Left out for whoever can't add it. */
  go?: () => void;
};

export function Checklist({ checks }: { checks: Check[] }) {
  return (
    <div>
      <p className="flex justify-between gap-3 text-sm">
        <span className="font-semibold">What the website needs</span>
        <span className="shrink-0 text-text-secondary">
          {checks.filter(({ done }) => done).length} of {checks.length} ready
        </span>
      </p>
      <ul className="mt-2 flex flex-col gap-2">
        {checks.map(({ key, label, done, go }) => {
          const Icon = done ? CircleCheck : Circle;
          const line = (
            <>
              <Icon aria-hidden className={`size-5 shrink-0 ${done ? "text-success" : "text-warning"}`} />
              <span className="min-w-0 wrap-anywhere">
                {label}
                <span className="sr-only">: {done ? "done" : go ? "missing, go there" : "missing"}</span>
              </span>
            </>
          );
          return (
            <li key={key} className="text-sm">
              {go && !done ? (
                <button
                  type="button"
                  onClick={go}
                  className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-field bg-control px-3 py-2 text-left transition hover:bg-control-hover"
                >
                  {line}
                  <ArrowRight aria-hidden className="ml-auto size-4 shrink-0" />
                </button>
              ) : (
                <div className="flex items-center gap-2 px-3">{line}</div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Follows the form. `missing`: what only the server found missing, in its own words: "prices:TSL-70-57" */
export function FormChecklist({ missing }: { missing: string[] }) {
  const { can } = usePermissions();
  const { control, getValues, setFocus } = useFormContext<ProductForm>();
  const [photos, variants, sellingMode, shortDescription, description] = useWatch({
    control,
    name: ["photos", "variants", "sellingMode", "shortDescription", "description"],
  });
  const local = publishChecks({ photos, variants, sellingMode, shortDescription, description });
  const checks = [
    ...local.map((check) => ({ ...check, done: check.done && !missing.includes(check.key) })),
    ...missing
      .filter((key) => !local.some((check) => check.key === key))
      .map((key) => ({ key, label: `Both selling prices for ${key.replace("prices:", "")}`, done: false })),
  ];

  function goTo(key: string) {
    const index = getValues("variants").findIndex((row) => key === `prices:${row.sku.trim().toUpperCase()}`);
    if (index >= 0) setFocus(`variants.${index}.customerPricePaise`);
    else if (key === "scope") setFocus("shortDescription");
    else document.getElementById(key === "photo" ? "add-photo" : "add-variant")?.focus();
  }

  return (
    <Checklist
      checks={checks.map((check) => ({
        ...check,
        go: can("catalog.edit") || check.key.startsWith("prices:") ? () => goTo(check.key) : undefined,
      }))}
    />
  );
}
