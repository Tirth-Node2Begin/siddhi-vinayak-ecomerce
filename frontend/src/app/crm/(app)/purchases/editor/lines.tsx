import { CircleAlert, Trash2 } from "lucide-react";
import { useState } from "react";
import { Controller, useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { Button, ON_ROW } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { Tooltip } from "@/components/ui/tooltip";
import type { InventoryItem } from "@/lib/crm-api";
import { formatMoney } from "@/lib/format";
import type { PurchaseForm } from "@/shared/schemas/purchase";
import { Facts, Section } from "../../products/editor/parts";
import { lineSums, newLine } from "./form";
import { VariantPicker } from "./variant-picker";

const UNITS = { PIECE: "pieces", METRE: "metres", COIL: "coils", SET: "sets" };

/** What is bought: each SKU once, because a receipt gives it one cost. */
export function Lines() {
  const {
    control,
    getValues,
    setFocus,
    formState: { errors },
  } = useFormContext<PurchaseForm>();
  const { fields: lines, append, remove } = useFieldArray({ control, name: "items" });
  const [message, setMessage] = useState("");
  const wrong = errors.items?.root?.message ?? errors.items?.message;

  function add(item: InventoryItem) {
    const index = getValues("items").findIndex(({ variantId }) => variantId === item.id);
    if (index >= 0) {
      setMessage(`${item.sku} is already on line ${index + 1}. Change its quantity there.`);
      setFocus(`items.${index}.quantity`, { shouldSelect: true });
    } else {
      setMessage(`${item.sku} added as line ${lines.length + 1}.`);
      append(newLine(item), { focusName: `items.${lines.length}.quantity` });
    }
  }

  return (
    <Section title="Items" note="Costs are without GST. The GST rate comes from the product.">
      {lines.length > 0 && (
        <ol
          className="flex flex-col gap-3"
          // it would send the form in the middle of a line
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
          }}
        >
          {lines.map((line, index) => (
            <Line
              key={line.id}
              index={index}
              onRemove={() => {
                remove(index);
                setMessage(`${line.sku} removed.`);
                document.getElementById("add-sku")?.focus();
              }}
            />
          ))}
        </ol>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="add-sku" className="text-sm font-semibold">
          Add a SKU
        </label>
        <VariantPicker
          id="add-sku"
          aria-describedby={wrong ? "items-error" : undefined}
          aria-invalid={wrong ? true : undefined}
          onChange={add}
        />
        {wrong && (
          <p id="items-error" role="alert" className="flex items-center gap-1.5 text-sm text-danger">
            <CircleAlert aria-hidden className="size-4 shrink-0" />
            {wrong}
          </p>
        )}
        <p role="status" className="text-sm text-text-secondary">
          {message}
        </p>
      </div>
    </Section>
  );
}

function Line({ index, onRemove }: { index: number; onRemove: () => void }) {
  const {
    register,
    control,
    formState: { errors: all },
  } = useFormContext<PurchaseForm>();
  const line = useWatch({ control, name: `items.${index}` });
  const errors = all.items?.[index] as
    Partial<Record<"variantId" | "quantity" | "costPricePaise", { message?: string }>> | undefined;
  const sums = lineSums(line);
  return (
    <li
      aria-label={`Line ${index + 1}: ${line.sku}`}
      className="flex flex-col gap-3 rounded-field bg-bg-muted p-3 [--color-control:var(--color-bg)] md:p-4"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1 wrap-anywhere">
          <h3 className="font-semibold">{line.productName}</h3>
          <p className="text-sm text-text-secondary">
            {line.variantLabel} · <span className="font-mono">{line.sku}</span>
          </p>
          {errors?.variantId?.message && (
            <p role="alert" className="mt-1 flex items-center gap-1.5 text-sm text-danger">
              <CircleAlert aria-hidden className="size-4 shrink-0" />
              {errors.variantId.message}
            </p>
          )}
        </div>
        <Tooltip label="Remove">
          <Button
            variant="ghost"
            size="icon"
            className={ON_ROW}
            aria-label={`Remove line ${index + 1}, ${line.sku}`}
            onClick={onRemove}
          >
            <Trash2 aria-hidden className="size-5" />
          </Button>
        </Tooltip>
      </div>
      <div className="grid items-start gap-3 @lg:grid-cols-2">
        <Field label={`Quantity in ${UNITS[line.unit]}`} error={errors?.quantity?.message}>
          {(attributes) => (
            <Input
              {...attributes}
              {...register(`items.${index}.quantity`)}
              aria-required
              inputMode="numeric"
              autoComplete="off"
              className="tabular-nums"
            />
          )}
        </Field>
        <Field label="Cost for one, without GST" error={errors?.costPricePaise?.message}>
          {(attributes) => (
            <Controller
              control={control}
              name={`items.${index}.costPricePaise`}
              render={({ field }) => (
                <MoneyInput
                  {...attributes}
                  {...field}
                  aria-required
                  inclusive={false}
                  gstRateBp={line.gstRateBp}
                  preview="Costs"
                />
              )}
            />
          )}
        </Field>
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-border pt-3 text-sm tabular-nums">
        <Facts
          rows={[
            ["Without GST", sums && formatMoney(sums.taxablePaise)],
            [`GST ${line.gstRateBp / 100}%`, sums ? formatMoney(sums.taxPaise) : "–"],
          ]}
        />
        <p className="ml-auto font-semibold">Line total {sums ? formatMoney(sums.totalPaise) : "–"}</p>
      </div>
    </li>
  );
}
