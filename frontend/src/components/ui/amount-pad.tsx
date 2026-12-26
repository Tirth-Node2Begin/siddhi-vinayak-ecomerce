"use client";

import { CircleAlert, Delete } from "lucide-react";
import { useState, type ChangeEvent, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { formatMoney } from "@/lib/format";
import { Button } from "./button";

type Props = Omit<ComponentProps<"input">, "value" | "max" | "onChange"> & {
  /** Paise. 0 shows an empty pad. */
  value: number;
  onValueChange: (paise: number) => void;
  /** Paise: what is still to be paid. More is refused. */
  max: number;
};

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"];
const KEY_NAMES: Record<string, string> = { ".": "Point", back: "Delete the last digit" };
const grouped = new Intl.NumberFormat("en-IN");

/** What was typed or pasted as plain rupees ("₹1,248.5" → "1248.5"), or null when it isn't an amount. */
export function cleanAmount(text: string) {
  const plain = text.replace(/[₹,\s]/g, "");
  if (!/^\d*\.?\d{0,2}$/.test(plain)) return null;
  return plain.replace(/^0+(?=\d)/, "").replace(/^\./, "0.");
}

const toPaise = (rupees: string) => Math.round(Number(rupees) * 100);
const toRupees = (paise: number) => (paise === 0 ? "" : (paise / 100).toFixed(paise % 100 ? 2 : 0));

/** "1248.5" → "₹1,248.5" */
function display(rupees: string) {
  const [whole, paise] = rupees.split(".");
  if (!whole) return "";
  return `₹${grouped.format(Number(whole))}${paise === undefined ? "" : `.${paise}`}`;
}

/** A big amount with its own keypad, for phones. A keyboard and pasting work too.
    Adapted from Kokonut UI "amount-pad" (MIT, see THIRD-PARTY.md). */
export function AmountPad({ value, onValueChange, max, className, ...control }: Props) {
  const [typed, setTyped] = useState("");
  /** The amount that was there when too much was typed, so the message goes when it changes. */
  const [refusedAt, setRefusedAt] = useState<number | null>(null);
  // keeps "12." and "12.50" as they were typed, until the amount is changed from outside
  const rupees = toPaise(typed) === value ? typed : toRupees(value);

  /** Takes the new text or refuses it. Returns what the field shows afterwards. */
  function change(text: string) {
    const next = cleanAmount(text);
    if (next === null) return display(rupees);
    const paise = toPaise(next);
    setRefusedAt(paise > max ? value : null);
    if (paise > max) return display(rupees);
    setTyped(next);
    if (paise !== value) onValueChange(paise);
    return display(next);
  }

  /** The commas move while someone types in the middle, so put the caret back between the same digits. */
  function type({ currentTarget: input, nativeEvent }: ChangeEvent<HTMLInputElement>) {
    let after = input.value.slice(input.selectionStart ?? undefined).replace(/[₹,]/g, "").length;
    const shown = change(input.value);
    input.value = shown;
    let caret = shown.length;
    for (; after > 0 && caret > 0; caret--) if (shown[caret - 1] !== ",") after--;
    // Backspace and Delete step over a comma. On the wrong side of it they would only ever take away the comma.
    if (shown[caret - 1] === "," && (nativeEvent as InputEvent).inputType !== "deleteContentForward") caret--;
    input.setSelectionRange(caret, caret);
  }

  return (
    <div className={cn("mx-auto flex w-full max-w-xs flex-col items-center gap-2", className)}>
      <input
        {...control}
        // the keypad below is the keyboard on a phone
        inputMode="none"
        autoComplete="off"
        placeholder="₹0"
        value={display(rupees)}
        onChange={type}
        className="h-14 w-full rounded-field bg-transparent text-center text-4xl font-semibold tracking-[-0.02em] placeholder:text-text-muted"
      />
      <p role="status" className="flex min-h-5 items-center gap-1.5 text-sm/5 text-danger">
        {refusedAt === value && (
          <>
            <CircleAlert aria-hidden className="size-4 shrink-0" />
            At most {formatMoney(max)}
          </>
        )}
      </p>
      <Button size="sm" onClick={() => change(toRupees(max))}>
        Full amount {formatMoney(max)}
      </Button>
      <div className="mt-2 grid w-full grid-cols-3 gap-2">
        {KEYS.map((key) => (
          <button
            key={key}
            type="button"
            aria-label={KEY_NAMES[key]}
            // the field takes the keyboard, so Tab doesn't have to pass twelve keys
            tabIndex={-1}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => change(key === "back" ? rupees.slice(0, -1) : rupees + key)}
            className="grid h-14 cursor-pointer touch-manipulation place-items-center rounded-control text-2xl transition select-none hover:bg-bg-muted active:bg-bg-selected"
          >
            {key === "back" ? <Delete aria-hidden className="size-6" /> : key}
          </button>
        ))}
      </div>
    </div>
  );
}
