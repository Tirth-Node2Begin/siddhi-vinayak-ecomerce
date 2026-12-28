"use client";

import { ArrowDown, ArrowUp, FileText, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Tooltip } from "@/components/ui/tooltip";

/**
 * Scrolls to something in the side column. The browser can't do that by itself: while the column sticks to the bottom of
 * the window, its top comes back only near the top of the page.
 */
export function scrollToSide(target: Element) {
  const column = target.closest("[data-side]")!;
  const offset = target.getBoundingClientRect().top - column.getBoundingClientRect().top;
  window.scrollBy(0, column.parentElement!.getBoundingClientRect().top + offset - 80); // 80: below the phone's top bar
}

/** By the width of the page's content, not the window's: a pinned menu takes some of it. */
export function Columns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="@container">
      <div className="grid gap-4 @4xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-4">{main}</div>
        <div className="flex min-w-0 flex-col">
          {/* At the end of its cell and held up from below, so all of it can be reached however long it is. 6rem is the
              save bar; the least height keeps a short column at the top. */}
          <div
            data-side
            onFocus={({ target, currentTarget }) => {
              // the open list of a select isn't in here for the browser, only for React
              if (currentTarget.contains(target) && target.getBoundingClientRect().bottom < 20) scrollToSide(target);
            }}
            className="flex flex-col gap-4 @4xl:sticky @4xl:bottom-24 @4xl:mt-auto @4xl:min-h-[min(100%,calc(100dvh-7rem))]"
          >
            {side}
          </div>
        </div>
      </div>
    </div>
  );
}

type SectionProps = {
  /** For a section that something on the page leads to */
  id?: string;
  title: string;
  note?: string;
  /** At the right end of the title, below it when there is no room */
  action?: ReactNode;
  children: ReactNode;
};

/** The fields in it go by its own width, since it can be in either column. */
export function Section({ id, title, note, action, children }: SectionProps) {
  return (
    <Card className="@container flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-60">
          <CardTitle id={id} tabIndex={id ? -1 : undefined}>
            {title}
          </CardTitle>
          {note && <p className="mt-1 text-sm text-text-secondary">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </Card>
  );
}

export const Mono = ({ children }: { children: string }) => <span className="font-mono">{children}</span>;

/** Around a KeyValueList: in the main column a name and its value would be too far apart to read as one line. */
export const TWO_COLUMNS = "@xl:[&>dl]:grid @xl:[&>dl]:grid-cols-2 @xl:[&>dl]:gap-x-10";

/** Short facts one after the other. One without a value (null or "") is left out. */
export function Facts({ rows }: { rows: [name: string, value: ReactNode][] }) {
  if (!rows.some(([, value]) => value)) return null;
  return (
    <dl className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
      {rows.map(
        ([name, value]) =>
          value && (
            <div key={name} className="flex min-w-0 gap-1.5">
              <dt className="text-text-secondary">{name}</dt>
              <dd className="min-w-0 wrap-anywhere">{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

export function FileLink({ url, name }: { url: string; name: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="flex min-h-11 min-w-0 items-center gap-2 self-start rounded-field bg-control px-3 py-2 transition hover:bg-control-hover"
    >
      <FileText aria-hidden className="size-5 shrink-0" />
      <span className="wrap-anywhere">{name}</span>
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/** For a ghost button on a `bg-muted` row, where its usual hover can't be seen */
export const ON_ROW = "hover:bg-bg-selected";

type RowButtonsProps = {
  /** "photo 2", for screen readers */
  name: string;
  index: number;
  count: number;
  onMove: (to: number) => void;
  /** Left out for a row that has to stay */
  onRemove?: () => void;
};

/** Up, down and remove, for the keyboard and for fingers. */
export function RowButtons({ name, index, count, onMove, onRemove }: RowButtonsProps) {
  return (
    <div className="flex">
      <Tooltip label="Move up">
        <Button
          variant="ghost"
          size="icon"
          className={ON_ROW}
          aria-label={`Move ${name} up`}
          aria-disabled={index === 0}
          onClick={() => onMove(index - 1)}
        >
          <ArrowUp aria-hidden className="size-5" />
        </Button>
      </Tooltip>
      <Tooltip label="Move down">
        <Button
          variant="ghost"
          size="icon"
          className={ON_ROW}
          aria-label={`Move ${name} down`}
          aria-disabled={index === count - 1}
          onClick={() => onMove(index + 1)}
        >
          <ArrowDown aria-hidden className="size-5" />
        </Button>
      </Tooltip>
      {onRemove && (
        <Tooltip label="Remove">
          <Button variant="ghost" size="icon" className={ON_ROW} aria-label={`Remove ${name}`} onClick={onRemove}>
            <Trash2 aria-hidden className="size-5" />
          </Button>
        </Tooltip>
      )}
    </div>
  );
}
