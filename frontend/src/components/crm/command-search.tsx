"use client";

import { CornerDownLeft, Search, X } from "lucide-react";
import Link from "next/link";
import { Dialog as Radix } from "radix-ui";
import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { SHADE, useReturnFocus } from "@/components/ui/dialog";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/cn";

export type SearchGroup = {
  /** "Pages", "Orders" */
  label: string;
  /** The links are called by an order number or SKU, which is written in the code font. */
  codes?: boolean;
  /** `hint` stands behind the label and is searched too: a name, a phone number, a status. */
  links: { href: string; label: string; hint?: string }[];
};

const PROMPT = "Search orders, products, people";
const KEYCAP = "rounded-badge border border-border bg-bg-muted px-2 font-sans text-xs/5 text-text-secondary";

const withoutSpaces = (text: string) => text.toLowerCase().replace(/\s/g, "");

function isTyping(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable || target.matches("input, textarea, select"));
}

/** The pill in the top bar and its panel. Ctrl K, ⌘ K and / open it from anywhere.
    Adapted from Kokonut UI "command-button" (MIT, see THIRD-PARTY.md). */
export function CommandSearch({ groups }: { groups: SearchGroup[] }) {
  const [open, setOpen] = useState(false);
  const returnFocus = useReturnFocus();

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      const command = (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === "k";
      if (!command && (event.key !== "/" || isTyping(event.target))) return;
      event.preventDefault(); // Ctrl K also belongs to the address bar, and / to the find bar
      setOpen(true);
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  return (
    <Radix.Root open={open} onOpenChange={setOpen}>
      <Radix.Trigger
        aria-label={PROMPT}
        aria-keyshortcuts="Control+K /"
        className={cn(
          buttonClass(),
          "w-11 border-transparent px-0 md:w-full md:max-w-90 md:min-w-0 md:shrink md:justify-start md:border-border-input md:px-4 md:font-normal",
        )}
      >
        <Search aria-hidden className="size-5 shrink-0" />
        <span className="hidden truncate text-text-secondary md:inline">{PROMPT}</span>
        <span className="ml-auto hidden gap-1 md:flex pointer-coarse:hidden">
          <kbd className={KEYCAP}>Ctrl</kbd>
          <kbd className={KEYCAP}>K</kbd>
        </span>
      </Radix.Trigger>
      <Radix.Portal>
        <Radix.Overlay className={SHADE} />
        <Radix.Content
          {...returnFocus}
          aria-describedby={undefined}
          className="fixed top-[10dvh] left-1/2 z-50 flex max-h-[80dvh] w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 animate-float flex-col overflow-hidden rounded-dialog bg-bg text-text shadow-float"
        >
          <Radix.Title className="sr-only">Search</Radix.Title>
          <Panel groups={groups} close={() => setOpen(false)} />
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

/** Its state is gone when the panel closes, so the next search starts empty. */
function Panel({ groups, close }: { groups: SearchGroup[]; close: () => void }) {
  const id = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const list = useRef<HTMLDivElement>(null);

  const words = query.toLowerCase().trim().split(/\s+/);
  const found = groups
    .map((group) => ({
      ...group,
      // without spaces, so 9998320254 finds +91 99983 20254
      links: group.links.filter((link) => {
        const text = withoutSpaces(link.label + (link.hint ?? ""));
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter((group) => group.links.length > 0);

  // the focus stays in the field; the arrows only move the marked link
  function onKeyDown(event: ReactKeyboardEvent) {
    const links = list.current?.querySelectorAll<HTMLElement>("[role=option]");
    if (!links?.length || event.nativeEvent.isComposing) return;
    // "?." because the caller's list can get shorter while the panel is open
    if (event.key === "Enter") links[active]?.click();
    else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = (active + (event.key === "ArrowDown" ? 1 : -1) + links.length) % links.length;
      setActive(next);
      links[next].scrollIntoView({ block: "nearest" });
    }
  }

  let index = -1;
  return (
    <>
      <div className="flex items-center gap-3 border-b-2 border-border pr-2.5 pl-5 has-[input:focus-visible]:border-focus">
        <Search aria-hidden className="size-5 shrink-0 text-text-secondary" />
        <input
          role="combobox"
          aria-label={PROMPT}
          aria-expanded={found.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={found.length > 0 ? `${id}-${active}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder={PROMPT}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          className="h-16 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-text-muted"
        />
        <Tooltip label="Close">
          <Radix.Close asChild>
            <Button variant="ghost" size="icon" aria-label="Close">
              <X aria-hidden className="size-5" />
            </Button>
          </Radix.Close>
        </Tooltip>
      </div>
      <div ref={list} id={`${id}-list`} role="listbox" aria-label="Found" className="overflow-y-auto p-2">
        {found.map((group) => (
          <div key={group.label} role="group" aria-label={group.label}>
            <p
              aria-hidden
              className="px-3 pt-3 pb-1 text-xs font-semibold tracking-[0.06em] text-text-secondary uppercase"
            >
              {group.label}
            </p>
            {group.links.map((link) => {
              const position = ++index;
              const selected = position === active;
              return (
                <Link
                  key={link.href}
                  id={`${id}-${position}`}
                  role="option"
                  aria-selected={selected}
                  tabIndex={-1}
                  href={link.href}
                  onClick={close}
                  onMouseMove={() => setActive(position)}
                  className="flex min-h-11 scroll-mt-9 scroll-mb-2 items-center gap-3 rounded-field px-3 text-[15px]/5 aria-selected:bg-bg-muted"
                >
                  <span className={cn("shrink-0", group.codes && "font-mono text-sm")}>{link.label}</span>
                  <span className="truncate text-sm text-text-secondary">{link.hint}</span>
                  {selected && <CornerDownLeft aria-hidden className="ml-auto size-4 shrink-0" />}
                </Link>
              );
            })}
          </div>
        ))}
      </div>
      <p role="status" className={cn(found.length === 0 && "px-5 pt-2 pb-8 text-center text-text-secondary")}>
        {found.length === 0 && `Nothing found for “${query.trim()}”.`}
      </p>
    </>
  );
}
