"use client";

import { keepPreviousData, skipToken, useQuery } from "@tanstack/react-query";
import { Check, Plus, Search } from "lucide-react";
import { Popover as Radix } from "radix-ui";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";
import { fieldClass } from "@/components/ui/field";
import { useDebounce } from "@/hooks/use-debounce";
import { ApiError } from "@/lib/api-client";
import { cn } from "@/lib/cn";
import type { Page } from "@/lib/crm-api";

type Search = { q: string; pageSize: number };

export type LookupProps<T> = {
  /** From Field */
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: true;
  /** Needed outside a Field */
  "aria-label"?: string;
  ref?: Ref<HTMLInputElement>;
  value: T | null;
  onChange: (value: T) => void;
  onBlur?: () => void;
  disabled?: boolean;
};

type Props<T> = LookupProps<T> & {
  placeholder: string;
  /** What the field shows for the chosen one */
  text: (value: T) => string;
  option: (value: T) => ReactNode;
  /** "No active vendor matches." */
  none: string;
  /** Always the last entry of the list, such as "Add new vendor" */
  action?: { label: string; onSelect: () => void };
} & (
    | { queryKey: (search: Search) => readonly unknown[]; queryFn: (search: Search) => Promise<Page<T>>; local?: never }
    | { local: T[]; queryKey?: never; queryFn?: never }
  );

/** Find a record on the server or among the loaded choices. Arrows and Enter choose, Escape closes. */
export function Lookup<T extends { id: string }>(props: Props<T>) {
  const { value, onChange, onBlur, queryKey, queryFn, local, text, option, none, action, ...input } = props;
  const list = useId();
  const box = useRef<HTMLDivElement>(null);
  const options = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  /** null: nobody is searching, and the field shows what is chosen */
  const [typed, setTyped] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const words = (typed ?? "").trim();
  const match = words.toLowerCase();
  const search = { q: useDebounce(words), pageSize: 10 };
  const { data, error, isPlaceholderData, refetch } = useQuery({
    queryKey: queryKey?.(search) ?? ["local-lookup"],
    queryFn: queryFn ? () => queryFn(search) : skipToken,
    placeholderData: keepPreviousData,
    enabled: open && !!queryFn,
  });
  // while the next letters are on their way, Enter must not choose what the letters before found
  const settled = !!local || (search.q === words && !isPlaceholderData && !error);
  const found = local ? local.filter((item) => text(item).toLowerCase().includes(match)) : (data?.items ?? []);
  const count = found.length + (action ? 1 : 0);

  function close() {
    setOpen(false);
    setTyped(null);
  }
  function show() {
    if (open) return;
    setActive(0);
    setOpen(true);
  }
  function choose(index: number) {
    if (index < found.length) {
      if (!settled) return;
      onChange(found[index]);
    }
    close();
    if (index === found.length) action?.onSelect();
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault(); // it would send the form
      if (open && active < count) choose(active);
      else show();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) return show();
      if (count === 0) return;
      const next = (active + (event.key === "ArrowDown" ? 1 : -1) + count) % count;
      setActive(next);
      options.current?.querySelectorAll("[role=option]")[next]?.scrollIntoView({ block: "nearest" });
    } else if (event.key === "Tab") close();
  }

  const row = (index: number, selected: boolean, content: ReactNode) => (
    <div
      key={index < found.length ? found[index].id : "action"}
      id={`${list}-${index}`}
      role="option"
      aria-selected={index === active}
      onMouseMove={() => setActive(index)}
      onClick={() => choose(index)}
      className="flex min-h-11 cursor-pointer items-center gap-3 rounded-badge px-3 py-2 text-[15px]/5 aria-selected:bg-bg-muted"
    >
      <div className="min-w-0 flex-1 wrap-anywhere">{content}</div>
      {selected && <Check aria-hidden className="size-4 shrink-0" />}
    </div>
  );

  return (
    <Radix.Root open={open} onOpenChange={(next) => (next ? show() : close())}>
      <Radix.Anchor asChild>
        <div ref={box} className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-3 left-3 size-5 text-text-secondary" />
          <input
            {...input}
            role="combobox"
            aria-expanded={open}
            aria-controls={open ? list : undefined}
            aria-activedescendant={open && active < count ? `${list}-${active}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            spellCheck={false}
            value={typed ?? (value ? text(value) : "")}
            onClick={(event) => {
              if (local && !open) event.currentTarget.select();
              show();
            }}
            onChange={(event) => {
              setTyped(event.target.value);
              setActive(0);
              setOpen(true);
            }}
            onKeyDown={onKeyDown}
            onBlur={onBlur}
            className={cn(fieldClass, "truncate pl-10 placeholder:text-text-muted")}
          />
        </div>
      </Radix.Anchor>
      <Radix.Portal>
        <Radix.Content
          align="start"
          sideOffset={6}
          collisionPadding={16}
          // the focus stays in the field; the arrows only move the marked entry
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onMouseDown={(event) => event.preventDefault()}
          onInteractOutside={(event) => box.current?.contains(event.target as Node) && event.preventDefault()}
          className="on-card z-50 flex max-h-[min(20rem,var(--radix-popover-content-available-height))] w-(--radix-popover-trigger-width) min-w-64 animate-float flex-col overflow-hidden rounded-field border-border bg-bg text-text shadow-float dark:border"
        >
          <div ref={options} id={list} role="listbox" aria-label="Found" className="overflow-y-auto p-1.5">
            {!error && (
              <div className={cn(!settled && "opacity-40")}>
                {found.map((one, index) => row(index, one.id === value?.id, option(one)))}
              </div>
            )}
            {action &&
              row(
                found.length,
                false,
                <span className="flex items-center gap-2 font-semibold">
                  <Plus aria-hidden className="size-4 shrink-0" />
                  {action.label}
                </span>,
              )}
          </div>
          <div role="status" className="px-4 text-sm text-text-secondary not-empty:py-3">
            {error ? (
              <>
                {error instanceof ApiError ? error.message : "Couldn't search."}{" "}
                <button
                  type="button"
                  onClick={() => void refetch()}
                  className="cursor-pointer rounded-field font-semibold hover:bg-bg-muted"
                >
                  Try again
                </button>
              </>
            ) : !settled ? (
              "Searching…"
            ) : found.length === 0 ? (
              none
            ) : data && data.total > found.length ? (
              `The first ${found.length} of ${data!.total.toLocaleString("en-IN")}. Type more to narrow it down.`
            ) : null}
          </div>
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}
