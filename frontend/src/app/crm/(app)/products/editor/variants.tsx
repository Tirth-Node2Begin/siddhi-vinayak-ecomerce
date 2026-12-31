"use client";

import { Plus, X } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Controller, useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { Badge } from "@/components/ui/badge";
import { Button, ON_ROW } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { MoneyInput } from "@/components/ui/money-input";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import { usePermissions } from "@/hooks/use-permissions";
import { cn } from "@/lib/cn";
import type { ProductDetail } from "@/lib/crm-api";
import { formatMoney, formatQuantity } from "@/lib/format";
import { uuid } from "@/lib/uuid";
import type { ProductForm } from "@/shared/schemas/product";
import { Facts, Mono, RowButtons, Section } from "./parts";

const PRICES = [
  { key: "customerPricePaise", label: "Customer price", preview: "Customer pays" },
  { key: "retailerPricePaise", label: "Retailer price", preview: "Retailer pays" },
  { key: "mrpPaise", label: "MRP", preview: "MRP is" },
] as const;

type Props = {
  product: ProductDetail | null;
  isPublished: boolean;
  /** Whether the variant with this key is on the server; then it can only be switched off */
  isSaved: (key: string) => boolean;
};

export function Variants({ product, isPublished, isSaved }: Props) {
  const { can } = usePermissions();
  const canEdit = can("catalog.edit");
  const { control, getValues, setValue } = useFormContext<ProductForm>();
  const { fields: rows, append, move, remove } = useFieldArray({ control, name: "variants" });
  const gstRateBp = useWatch({ control, name: "gstRateBp" });
  const [inclusive, setInclusive] = useState(false);
  const [message, setMessage] = useState("");

  function add() {
    const last = getValues("variants").at(-1);
    const highest = Math.max(-1, ...getValues("variants").map((row) => row.sortOrder));
    append(
      {
        key: `new-${uuid()}`,
        sku: "",
        label: "",
        options: last?.options.map(({ name }) => ({ name, value: "" })) ?? [],
        lowStockLevel: last?.lowStockLevel ?? "0",
        sortOrder: Math.min(highest + 1, 10_000),
        isActive: true,
        mrpPaise: null,
        customerPricePaise: null,
        retailerPricePaise: null,
      },
      { focusName: `variants.${rows.length}.sku` },
    );
  }

  function moveTo(from: number, to: number) {
    move(from, to);
    rows.forEach((_, index) => setValue(`variants.${index}.sortOrder`, index, { shouldDirty: true }));
    setMessage(`Variant ${from + 1} is now variant ${to + 1} of ${rows.length}.`);
  }

  function removeRow(index: number) {
    const { key } = getValues(`variants.${index}`);
    getValues("photos").forEach((photo, position) => {
      if (photo.variant === key) setValue(`photos.${position}.variant`, "", { shouldDirty: true });
    });
    remove(index);
    setMessage(`Variant ${index + 1} removed.`);
    document.getElementById("add-variant")?.focus();
  }

  return (
    <Section
      title="Variants"
      note={`Each one has its own SKU, prices and stock.${canEdit ? " You get a warning when the stock is at or below the low-stock level." : ""}`}
      action={
        can("prices.edit") &&
        rows.length > 0 && (
          // switched off, only the switch itself is dimmed: the line under it says what to do first
          <div className="w-full @xl:-mt-2.5 @xl:w-72 [&_button:disabled]:opacity-60 [&>label:has(:disabled)]:opacity-100">
            <Switch
              checked={inclusive && gstRateBp !== null}
              onCheckedChange={setInclusive}
              disabled={gstRateBp === null}
              description={
                gstRateBp === null
                  ? "Choose the GST rate under Tax first."
                  : "Type prices with the GST in them. They are stored without it."
              }
            >
              Enter incl. GST
            </Switch>
          </div>
        )
      }
    >
      {rows.length === 0 && <p className="text-text-secondary">No variants yet. A product needs at least one.</p>}
      {rows.length > 0 && (
        <ol className="flex flex-col gap-4">
          {rows.map((row, index) => (
            <Row
              key={row.key}
              index={index}
              count={rows.length}
              saved={product?.variants.find(({ id }) => id === row.key)}
              removable={canEdit && !isSaved(row.key)}
              askBeforeOff={isPublished && isSaved(row.key)}
              unit={product?.unit ?? "PIECE"}
              inclusive={inclusive && gstRateBp !== null}
              gstRateBp={gstRateBp}
              onMove={(to) => moveTo(index, to)}
              onRemove={() => removeRow(index)}
            />
          ))}
        </ol>
      )}
      {canEdit && (
        <Button id="add-variant" className="self-start" onClick={add}>
          <Plus aria-hidden className="size-4" />
          Add variant
        </Button>
      )}
      <p role="status" className="sr-only">
        {message}
      </p>
    </Section>
  );
}

type RowProps = {
  index: number;
  count: number;
  saved: ProductDetail["variants"][number] | undefined;
  removable: boolean;
  askBeforeOff: boolean;
  unit: ProductDetail["unit"];
  inclusive: boolean;
  gstRateBp: number | null;
  onMove: (to: number) => void;
  onRemove: () => void;
};

function Row(props: RowProps) {
  const { index, count, saved, removable, askBeforeOff, unit, inclusive, gstRateBp, onMove, onRemove } = props;
  const { can, needs } = usePermissions();
  const canEdit = can("catalog.edit");
  const canPrice = can("prices.edit");
  const {
    register,
    control,
    trigger,
    formState: { errors: all },
  } = useFormContext<ProductForm>();
  const row = useWatch({ control, name: `variants.${index}` });
  const errors = all.variants?.[index];
  const [asking, setAsking] = useState(false);
  const name = row.label || row.sku || `Variant ${index + 1}`;

  return (
    <li
      aria-label={name}
      className="flex flex-col gap-3 rounded-field bg-bg-muted p-3 [--color-control:var(--color-bg)] md:p-4"
    >
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1">
        <div className="flex min-h-11 min-w-0 flex-1 basis-60 flex-col justify-center gap-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="font-semibold wrap-anywhere">{name}</h3>
            {removable && <Badge tone="warning">Not saved yet</Badge>}
            {!row.isActive && <Badge tone="neutral">Switched off</Badge>}
          </div>
          <Facts
            rows={[
              ...(canEdit
                ? []
                : ([
                    ["SKU", <Mono key="sku">{row.sku}</Mono>],
                    ...row.options.map(({ name, value }) => [name, value]),
                  ] as [string, ReactNode][])),
              ...(saved ? stockAndCost(saved, unit) : []),
            ]}
          />
          {!row.isActive && <p className="text-sm">It can&apos;t be bought. Its stock and old orders stay.</p>}
        </div>
        {canEdit && (
          <div className="ml-auto flex items-start">
            <div className="px-3 [&>label]:hover:bg-bg-selected">
              <Controller
                control={control}
                name={`variants.${index}.isActive`}
                render={({ field }) => (
                  <>
                    <Switch
                      checked={field.value}
                      onCheckedChange={(on) => (on || !askBeforeOff ? field.onChange(on) : setAsking(true))}
                    >
                      Active
                    </Switch>
                    <ConfirmDialog
                      open={asking}
                      onOpenChange={setAsking}
                      title={`Switch off ${name}?`}
                      description="It leaves the website as soon as you save. Its stock and old orders stay as they are."
                      confirmLabel="Switch off"
                      danger
                      onConfirm={() => {
                        field.onChange(false);
                        setAsking(false);
                      }}
                    />
                  </>
                )}
              />
            </div>
            <RowButtons
              name={`variant ${index + 1}`}
              index={index}
              count={count}
              onMove={onMove}
              onRemove={removable ? onRemove : undefined}
            />
          </div>
        )}
      </div>
      {canEdit && (
        <div className="grid items-start gap-3 @lg:grid-cols-[1fr_1fr_8rem]">
          <Field label="SKU" error={errors?.sku?.message}>
            {(attributes) => (
              <Input
                {...attributes}
                {...register(`variants.${index}.sku`)}
                aria-required
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                className="font-mono uppercase"
              />
            )}
          </Field>
          <Field label="Label" error={errors?.label?.message}>
            {(attributes) => (
              <Input
                {...attributes}
                {...register(`variants.${index}.label`)}
                aria-required
                autoComplete="off"
                placeholder="70 W · 5700 K"
              />
            )}
          </Field>
          <Field label="Low-stock level" error={errors?.lowStockLevel?.message}>
            {(attributes) => (
              <Input
                {...attributes}
                {...register(`variants.${index}.lowStockLevel`)}
                inputMode="numeric"
                autoComplete="off"
              />
            )}
          </Field>
        </div>
      )}
      <div className="grid items-start gap-3 @lg:grid-cols-3">
        {PRICES.map(({ key, label, preview }) => (
          <Field key={key} label={label} error={errors?.[key]?.message}>
            {(attributes) => (
              <Controller
                control={control}
                name={`variants.${index}.${key}`}
                render={({ field }) => (
                  <Tooltip label={needs("prices.edit")}>
                    <MoneyInput
                      {...attributes}
                      ref={field.ref}
                      name={field.name}
                      value={field.value}
                      onChange={(paise) => {
                        field.onChange(paise);
                        // the rules compare the three, so what is wrong with one can be solved in another
                        const wrong = PRICES.filter((price) => errors?.[price.key]);
                        if (wrong.length > 0)
                          void trigger(wrong.map((price) => `variants.${index}.${price.key}` as const));
                      }}
                      onBlur={field.onBlur}
                      readOnly={!canPrice}
                      aria-disabled={!canPrice || undefined}
                      inclusive={inclusive}
                      gstRateBp={gstRateBp}
                      preview={preview}
                    />
                  </Tooltip>
                )}
              />
            )}
          </Field>
        ))}
      </div>
      {canEdit && <Options index={index} />}
    </li>
  );
}

export function stockAndCost(
  { id, stockOnHand, costPricePaise: cost }: ProductDetail["variants"][number],
  unit: ProductDetail["unit"],
): [string, ReactNode][] {
  return [
    [
      "Stock on hand",
      <Link
        key="stock"
        href={`/crm/inventory/view/?id=${id}`}
        className="rounded-field font-semibold hover:bg-bg-muted"
      >
        {formatQuantity(stockOnHand, unit)}
      </Link>,
    ],
    // the key is only there for a role that may see it
    ["Cost price, without GST", cost !== undefined && (cost === null ? "Not known yet" : formatMoney(cost))],
  ];
}

function Options({ index }: { index: number }) {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<ProductForm>();
  const name = `variants.${index}.options` as const;
  const { fields: options, append, remove } = useFieldArray({ control, name });
  const wrong = errors.variants?.[index]?.options;
  return (
    <div role="group" aria-label="Options" className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-sm font-semibold">Options</p>
        <p className="text-sm text-text-muted">What tells this SKU apart, such as Wattage: 70 W</p>
        <Button
          id={`${name}.add`}
          size="sm"
          className="ml-auto"
          disabled={options.length >= 10}
          onClick={() => append({ name: "", value: "" })}
        >
          <Plus aria-hidden className="size-4" />
          Add option
        </Button>
      </div>
      {options.length > 0 && (
        <div className="grid items-start gap-x-4 gap-y-3 @3xl:grid-cols-2">
          {options.map((option, position) => (
            <div key={option.id} role="group" aria-label={`Option ${position + 1}`} className="flex items-start gap-2">
              <div className="grid min-w-0 flex-1 grid-cols-2 gap-2">
                {(["name", "value"] as const).map((part) => (
                  <Field
                    key={part}
                    label={part === "name" ? "Name" : "Value"}
                    error={wrong?.[position]?.[part]?.message}
                  >
                    {(attributes) => (
                      <Input {...attributes} {...register(`${name}.${position}.${part}`)} autoComplete="off" />
                    )}
                  </Field>
                ))}
              </div>
              <Tooltip label="Remove">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove option ${position + 1}`}
                  className={cn("mt-6.5", ON_ROW)}
                  onClick={() => {
                    remove(position);
                    document.getElementById(`${name}.add`)?.focus();
                  }}
                >
                  <X aria-hidden className="size-5" />
                </Button>
              </Tooltip>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
