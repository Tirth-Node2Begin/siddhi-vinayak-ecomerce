"use client";

import { ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, fieldClass, Input } from "@/components/ui/field";
import { Popover } from "@/components/ui/popover";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { cn } from "@/lib/cn";
import { dateHint } from "@/lib/format";

type Option = { value: string; label: string };

/** `key` is its name in the address. */
export type Filter = { key: string; label: string } & (
  { kind: "several" | "one"; /** "All statuses" */ all: string; options: Option[] } | { kind: "date" }
);

type Props<Query> = {
  /** What can be typed in the search box: "Order, buyer or phone" */
  search: string;
  /** At most three; the others go into `more`. */
  filters?: Filter[];
  more?: Filter[];
  /** What is chosen now, by key. `q` is the search. */
  value: Query;
  onChange: (change: Partial<Query>) => void;
  onClear: () => void;
  /** The button that closes the drawer on phones: "Show 48 orders". Not needed without filters. */
  showLabel?: string;
};

type Values = Record<string, string | string[] | null>;
type FieldProps = { filter: Filter; values: Values; onChange: (change: Values) => void };

const isActive = (value: string | string[] | null) => !!value?.length;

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

function OneOf({ filter, values, onChange, ...props }: FieldProps & { id?: string; className?: string }) {
  if (filter.kind !== "one") return null;
  return (
    <Select
      {...props}
      aria-label={filter.label}
      value={(values[filter.key] as string | null) ?? ""}
      onValueChange={(value) => onChange({ [filter.key]: value || null })}
      placeholder={filter.all}
      options={[{ value: "", label: filter.all }, ...filter.options]}
    />
  );
}

/** With its label above it: in the drawer and under "More filters". */
function LabelledFilter({ filter, values, onChange }: FieldProps) {
  if (filter.kind === "several") {
    return (
      <fieldset>
        <legend className="text-sm font-semibold">{filter.label}</legend>
        <Choices filter={filter} values={values} onChange={onChange} />
      </fieldset>
    );
  }
  return (
    <Field
      label={filter.label}
      hint={filter.kind === "date" ? dateHint(values[filter.key] as string | null) : undefined}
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

/** In the row above the table, without a label: it says what is chosen, or "All …". */
function VisibleFilter({ filter, values, onChange }: FieldProps) {
  if (filter.kind === "date") return <LabelledFilter filter={filter} values={values} onChange={onChange} />;
  if (filter.kind === "one") {
    return <OneOf filter={filter} values={values} onChange={onChange} className="w-44" />;
  }
  const chosen = values[filter.key] as string[];
  const first = filter.options.find((option) => option.value === chosen[0])?.label ?? filter.all;
  return (
    <Popover
      label={filter.label}
      trigger={
        <button
          type="button"
          aria-label={`${filter.label}: ${first}${chosen.length > 1 ? ` and ${chosen.length - 1} more` : ""}`}
          className={cn(
            fieldClass,
            "flex w-52 cursor-pointer items-center justify-between gap-2",
            chosen.length === 0 && "text-text-muted",
          )}
        >
          <span className="truncate">{first}</span>
          {chosen.length > 1 && <span className="mr-auto">+{chosen.length - 1}</span>}
          <ChevronDown aria-hidden className="size-5 shrink-0 text-text-secondary" />
        </button>
      }
    >
      <Choices filter={filter} values={values} onChange={onChange} />
    </Popover>
  );
}

/** Search and filters above a list. On phones the filters open in a drawer. */
export function FilterBar<Query extends { q: string }>(props: Props<Query>) {
  const { search, filters = [], more = [], value, onChange, onClear, showLabel } = props;
  const [drawer, setDrawer] = useState(false);
  // the filters are data, so their keys and values can't be checked against Query here
  const values = value as Values;
  const change = onChange as (change: Values) => void;
  const count = (list: Filter[]) => list.filter((filter) => isActive(values[filter.key])).length;
  const all = [...filters, ...more];
  const active = count(all) + Number(isActive(value.q));

  const field = (filter: Filter) => (
    <LabelledFilter key={filter.key} filter={filter} values={values} onChange={change} />
  );
  const moreLabel = (text: string, chosen: number) => (
    <>
      <SlidersHorizontal aria-hidden className="size-4" />
      {text}
      {chosen > 0 && (
        <span className="min-w-5 rounded-badge bg-crm-action px-1.5 text-center text-xs/5 text-bg">
          {chosen}
          <span className="sr-only"> chosen</span>
        </span>
      )}
    </>
  );

  return (
    <div role="search" className="mb-4 flex flex-wrap items-center gap-2 md:gap-3">
      <div className="relative min-w-0 flex-1 md:max-w-80 md:min-w-60">
        <Search aria-hidden className="pointer-events-none absolute top-3 left-3 size-5 text-text-secondary" />
        <Input
          type="search"
          aria-label={`Search: ${search}`}
          placeholder={search}
          value={value.q}
          onChange={(event) => change({ q: event.target.value })}
          className="pl-10"
        />
      </div>

      <div className="flex flex-wrap items-center gap-3 max-md:hidden">
        {filters.map((filter) => (
          <VisibleFilter key={filter.key} filter={filter} values={values} onChange={change} />
        ))}
        {more.length > 0 && (
          <Popover label="More filters" trigger={<Button>{moreLabel("More filters", count(more))}</Button>}>
            <div className="flex flex-col gap-4">{more.map(field)}</div>
          </Popover>
        )}
        {active > 0 && (
          <Button variant="ghost" onClick={onClear} className="hover:bg-bg">
            Clear
          </Button>
        )}
      </div>

      {all.length > 0 && (
        <>
          <Button className="md:hidden" aria-haspopup="dialog" onClick={() => setDrawer(true)}>
            {moreLabel("Filters", count(all))}
          </Button>
          <Sheet
            side="bottom"
            title="Filters"
            open={drawer}
            onOpenChange={setDrawer}
            footer={
              <>
                <Button onClick={onClear} aria-disabled={active === 0}>
                  Clear
                </Button>
                <Button variant="crm-action" onClick={() => setDrawer(false)}>
                  {showLabel}
                </Button>
              </>
            }
          >
            <div className="flex flex-col gap-5">{all.map(field)}</div>
          </Sheet>
        </>
      )}
    </div>
  );
}
