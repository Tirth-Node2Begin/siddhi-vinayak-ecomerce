"use client";

import { SlidersHorizontal, X } from "lucide-react";
import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Popover } from "@/components/ui/popover";
import { dateHint, formatDateInSentence } from "@/lib/format";
import { CrmSearch } from "./crm-search";
import { Lookup } from "./lookup";
import { RangeFilter } from "./range-filter";
import { PageActions } from "./page-header";

type Option = { value: string; label: string };

/** `key` is its name in the address. */
export type Filter = { key: string; label: string } & (
  | { kind: "several"; /** "All statuses" */ all: string; options: Option[] }
  | { kind: "one"; all: string; options: Option[]; hint?: string; searchable?: boolean }
  | { kind: "range"; endKey: string; max: number }
  | { kind: "date" }
);

type Props<Query> = {
  onClearSearch: () => void;
  filters: Filter[];
  /** What is chosen now, by key. `q` is the search. */
  value: Query;
  onChange: (change: Partial<Query>) => void;
  onClear: () => void;
  /** How many there are. Until `settled` it is the number from before the last change. */
  total?: number;
  settled: boolean;
  /** One and many: ["product", "products"] */
  noun: [string, string];
  /** The main button of the page, such as "Add product" */
  action?: ReactNode;
};

type Values = Record<string, string | string[] | number | null>;
type FieldProps = { filter: Filter; values: Values; onChange: (change: Values) => void };

/** The address may hold a day that doesn't exist, and formatting that throws. */
const realDate = (day: string | null) => (day && !Number.isNaN(Date.parse(day)) ? day : null);

/** One chip for each chosen value, with what is left of its filter without it. */
const chipsOf = (filters: Filter[], values: Values) =>
  filters.flatMap((filter) => {
    if (filter.kind === "range") {
      const low = values[filter.key];
      const high = values[filter.endKey];
      if (low == null && high == null) return [];
      return [
        {
          key: `${filter.key}=${low}-${high}`,
          label: filter.label,
          value: high == null ? `${low}+` : `${low ?? 0}–${high}`,
          without: { [filter.key]: null, [filter.endKey]: null },
        },
      ];
    }
    const chosen = (values[filter.key] as string | string[] | null) || [];
    return [chosen].flat().map((value) => {
      const day = realDate(value);
      return {
        key: `${filter.key}=${value}`,
        label: filter.label,
        value:
          filter.kind === "date"
            ? day
              ? formatDateInSentence(day)
              : value
            : (filter.options.find((option) => option.value === value)?.label ?? value),
        without: { [filter.key]: Array.isArray(chosen) ? chosen.filter((other) => other !== value) : null },
      };
    });
  });

function Choices({ filter, values, onChange }: FieldProps) {
  if (filter.kind !== "several") return null;
  const chosen = values[filter.key] as string[];
  return filter.options.map((option) => (
    <Checkbox
      key={option.value}
      checked={chosen.includes(option.value)}
      onCheckedChange={(checked) =>
        onChange({
          [filter.key]: checked ? [...chosen, option.value] : chosen.filter((value) => value !== option.value),
        })
      }
    >
      {option.label}
    </Checkbox>
  ));
}

function OneOf({ filter, values, onChange, id }: FieldProps & { id?: string }) {
  if (filter.kind !== "one") return null;
  const value = (values[filter.key] as string | null) ?? "";
  if (filter.searchable) {
    return (
      <Lookup
        id={id}
        aria-label={filter.label}
        placeholder={filter.all}
        local={[{ id: "", label: filter.all }, ...filter.options.map(({ value, label }) => ({ id: value, label }))]}
        value={value ? { id: value, label: value } : null}
        onChange={(option) => onChange({ [filter.key]: option.id || null })}
        text={(option) => option.label}
        option={(option) => option.label}
        none="No matches found."
      />
    );
  }
  return (
    <Select
      id={id}
      aria-label={filter.label}
      value={value}
      onValueChange={(value) => onChange({ [filter.key]: value || null })}
      placeholder={filter.all}
      options={[{ value: "", label: filter.all }, ...filter.options]}
    />
  );
}

function LabelledFilter({ filter, values, onChange }: FieldProps) {
  if (filter.kind === "range") {
    return (
      <RangeFilter
        label={filter.label}
        max={filter.max}
        low={values[filter.key] as number | null}
        high={values[filter.endKey] as number | null}
        onChange={(low, high) => onChange({ [filter.key]: low, [filter.endKey]: high })}
      />
    );
  }
  if (filter.kind === "several") {
    return (
      <fieldset>
        <legend className="text-sm font-semibold">{filter.label}</legend>
        <div className="grid grid-cols-[auto_auto] justify-between gap-x-6">
          <Choices filter={filter} values={values} onChange={onChange} />
        </div>
      </fieldset>
    );
  }
  return (
    <Field
      label={filter.label}
      hint={filter.kind === "date" ? dateHint(realDate(values[filter.key] as string | null)) : filter.hint}
    >
      {(control) =>
        filter.kind === "one" ? (
          <OneOf {...control} filter={filter} values={values} onChange={onChange} />
        ) : (
          <Input
            {...control}
            type="date"
            max="9999-12-31" // without it the year takes six digits
            value={(values[filter.key] as string | null) ?? ""}
            onChange={(event) => onChange({ [filter.key]: event.target.value || null })}
          />
        )
      }
    </Field>
  );
}

/** One search and one filter dropdown with the active filters below, shared by list pages at every width.
    The dropdown is adapted from Watermelon UI "popover-9" (MIT, see THIRD-PARTY.md). */
export function FilterBar<Query extends { q: string }>(props: Props<Query>) {
  const { filters, value, onChange, onClear, onClearSearch, total = 0, settled, noun, action } = props;
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const values = value as Values;
  const change = onChange as (change: Values) => void;
  const chips = chipsOf(filters, values);
  const count = `${total.toLocaleString("en-IN")} ${noun[total === 1 ? 0 : 1]}`;

  // Screen readers hear the count once for each new search or filter: not on arrival, nor for sorting or another page
  const asked = [value.q, ...chips.map((chip) => chip.key)].join("\n");
  const [heard, setHeard] = useState({ asked, text: "" });
  if (settled && heard.asked !== asked) {
    setHeard({ asked, text: total === 0 ? `No ${noun[1]} found.` : `${count} found.` });
  }

  // a chip takes the focus with it when it goes, so a neighbour gets it first
  function remove({ currentTarget: chip }: MouseEvent, index: number) {
    const last = index === chips.length - 1;
    const next = chips.length === 1 ? button.current : last ? chip.previousElementSibling : chip.nextElementSibling;
    (next as HTMLElement | null)?.focus();
    change(chips[index].without);
  }

  return (
    <>
      <CrmSearch page query={value.q} onClear={onClearSearch} />
      <Popover
        label="Filters"
        open={open}
        onOpenChange={setOpen}
        className="flex w-96 flex-col overflow-hidden p-0"
        trigger={
          <Button ref={button} className="px-3 sm:min-w-36 sm:px-5">
            <SlidersHorizontal aria-hidden className="size-4" />
            Filters
            {chips.length > 0 && (
              <span className="min-w-5 rounded-badge bg-crm-action px-1.5 text-center text-xs/5 text-bg">
                {chips.length}
                <span className="sr-only"> chosen</span>
              </span>
            )}
          </Button>
        }
      >
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4">
          {filters.map(
            (filter) =>
              filter.kind !== "date" && (
                <LabelledFilter key={filter.key} filter={filter} values={values} onChange={change} />
              ),
          )}
          {/* side by side where a whole date with its icon fits twice; at the bottom, because only a chosen one has a hint */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(10.5rem,1fr))] items-end gap-x-3 gap-y-4 empty:hidden">
            {filters.map(
              (filter) =>
                filter.kind === "date" && (
                  <LabelledFilter key={filter.key} filter={filter} values={values} onChange={change} />
                ),
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-border p-4 *:grow">
          <Button onClick={onClear} aria-disabled={chips.length === 0}>
            Clear filters
          </Button>
          <Button variant="crm-action" onClick={() => setOpen(false)}>
            Show {count}
          </Button>
        </div>
      </Popover>
      {action && <PageActions>{action}</PageActions>}
      {chips.length > 0 && (
        <div role="group" aria-label="Active filters" className="flex w-full flex-wrap gap-2">
          {chips.map((chip, index) => (
            <Button
              key={chip.key}
              size="sm"
              aria-label={`Remove filter ${chip.label}: ${chip.value}`}
              onClick={(event) => remove(event, index)}
              className="max-w-full px-3"
            >
              <span className="truncate">
                <span className="font-normal text-text-secondary">{chip.label}:</span> {chip.value}
              </span>
              <X aria-hidden className="size-4 shrink-0" />
            </Button>
          ))}
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              button.current?.focus();
              onClear();
            }}
            className="px-3 hover:bg-bg"
          >
            Clear filters
          </Button>
        </div>
      )}
      <p role="status" className="sr-only">
        {/* a new element, so the same count is said again after another change */}
        <span key={heard.asked}>{heard.text}</span>
      </p>
    </>
  );
}
