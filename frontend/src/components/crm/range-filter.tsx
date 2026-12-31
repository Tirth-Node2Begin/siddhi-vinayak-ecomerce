import { Slider } from "radix-ui";
import { useState } from "react";

type Props = {
  label: string;
  max: number;
  low: number | null;
  high: number | null;
  onChange: (low: number | null, high: number | null) => void;
};

/** Show both ends while dragging, but only fetch once the user lets go. */
export function RangeFilter({ label, max, low, high, onChange }: Props) {
  const [draft, setDraft] = useState<number[]>();
  const limit = Math.max(max, low ?? 0, high ?? 0);
  const range = draft ?? [low ?? 0, high ?? limit];
  const thumb =
    "relative block size-5 cursor-grab rounded-full border-2 border-crm-action bg-bg shadow-sm before:absolute before:-inset-3 active:cursor-grabbing";

  return (
    <fieldset>
      <legend className="flex w-full justify-between text-sm font-semibold">
        {label}
        <span className="font-normal text-text-secondary tabular-nums">
          {range[0].toLocaleString("en-IN")} – {range[1].toLocaleString("en-IN")}
        </span>
      </legend>
      <Slider.Root
        className="relative mx-1 flex h-11 touch-none items-center select-none"
        max={Math.max(1, limit)}
        disabled={limit === 0}
        value={range}
        onValueChange={setDraft}
        onPointerCancel={() => setDraft(undefined)}
        onValueCommit={([from, to]) => {
          setDraft(undefined);
          onChange(from === 0 ? null : from, to === limit ? null : to);
        }}
      >
        <Slider.Track className="relative h-1.5 grow rounded-full bg-border">
          <Slider.Range className="absolute h-full rounded-full bg-crm-action" />
        </Slider.Track>
        <Slider.Thumb aria-label={`Minimum ${label.toLowerCase()}`} className={thumb} />
        <Slider.Thumb aria-label={`Maximum ${label.toLowerCase()}`} className={thumb} />
      </Slider.Root>
    </fieldset>
  );
}
