"use client";

import { useState, type ComponentProps } from "react";
import { formatMoney } from "@/lib/format";
import { exFromIncl, inclGst } from "@/shared/gst";
import { Input } from "./field";

const AMOUNT = /^(?=.*\d)(\d{0,9})(?:\.(\d{0,2}))?$/;

/** "₹1,180.50" → 118050 without going through a fraction. "" → null; not an amount → NaN. */
export function parseRupees(text: string): number | null {
  const plain = text.replace(/[₹,\s]/g, "");
  if (plain === "") return null;
  const match = AMOUNT.exec(plain);
  return match ? Number(match[1] || 0) * 100 + Number((match[2] ?? "").padEnd(2, "0")) : NaN;
}

/** 118050 → "1180.50", for a field */
export const writeRupees = (paise: number) => `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, "0")}`;

type Props = Omit<ComponentProps<"input">, "value" | "onChange"> & {
  /** Paise without GST. null = empty, NaN = what is typed is not an amount. */
  value: number | null;
  onChange: (paise: number | null) => void;
  /** The typed figure has the GST in it. */
  inclusive: boolean;
  /** Basis points; null while no rate is chosen */
  gstRateBp: number | null;
  /** "Customer pays": the start of the line under the field */
  preview: string;
};

/**
 * Rupees in the field, whole paise without GST in the form. The paise are the truth: the text is made from them, except
 * while it is what was typed for exactly these paise. So nothing changes a price but typing, and the line under the
 * field always tells what is stored, also after the GST rate changed.
 */
export function MoneyInput({ value, onChange, inclusive, gstRateBp, preview, readOnly, ...props }: Props) {
  const [typed, setTyped] = useState({ text: "", value: null as number | null, inclusive, gstRateBp });
  const withGst = inclusive && gstRateBp !== null;
  const isAmount = value !== null && !Number.isNaN(value);
  const own =
    Object.is(typed.value, value) &&
    (!isAmount || (typed.inclusive === inclusive && (!inclusive || typed.gstRateBp === gstRateBp)));
  const text = own ? typed.text : isAmount ? writeRupees(withGst ? inclGst(value, gstRateBp) : value) : "";

  function type(next: string) {
    const paise = parseRupees(next);
    const ex = withGst && paise !== null && !Number.isNaN(paise) ? exFromIncl(paise, gstRateBp).exPaise : paise;
    setTyped({ text: next, value: ex, inclusive, gstRateBp });
    onChange(ex);
  }

  const pays = isAmount && gstRateBp !== null ? inclGst(value, gstRateBp) : null;
  const wanted = own && withGst && pays !== null ? parseRupees(typed.text) : null;
  return (
    <>
      <div className="relative">
        {!readOnly && (
          <span aria-hidden className="absolute top-0 left-3 leading-11 text-text-secondary">
            ₹
          </span>
        )}
        <Input
          {...props}
          inputMode="decimal"
          autoComplete="off"
          readOnly={readOnly}
          value={readOnly ? (isAmount ? formatMoney(withGst ? inclGst(value, gstRateBp) : value) : "Not set") : text}
          onChange={(event) => type(event.target.value)}
          className={readOnly ? "tabular-nums" : "pl-8 tabular-nums"}
        />
      </div>
      {isAmount && (
        <p className="text-sm text-text-secondary">
          {wanted !== null && wanted !== pays && `${formatMoney(wanted)} can't be reached to the paisa. `}
          {pays === null
            ? `${formatMoney(value)} + GST. Choose the rate under Tax.`
            : `${preview} ${formatMoney(pays)} incl. ${gstRateBp! / 100}% GST`}
        </p>
      )}
    </>
  );
}
