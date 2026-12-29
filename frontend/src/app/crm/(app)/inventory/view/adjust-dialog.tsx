"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Controller, useForm, useWatch } from "react-hook-form";
import { FormDialog, useIdempotencyKey } from "@/components/crm/form-dialog";
import { KeyValueList } from "@/components/crm/key-value-list";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toaster";
import { ApiError, isUnclear } from "@/lib/api-client";
import { adjustStock, type InventoryItem } from "@/lib/crm-api";
import { formatQuantity } from "@/lib/format";
import { refreshStock } from "@/lib/query-keys";
import { ADJUSTMENT_REASONS } from "@/shared/constants";
import { adjustmentSchema, type AdjustmentForm, type AdjustmentValues } from "@/shared/schemas/stock";

const signed = (change: number) => (change > 0 ? `+${change.toLocaleString("en-IN")}` : change.toLocaleString("en-IN"));

type Props = {
  /** With the latest stock, also while the dialog is open */
  variant: InventoryItem;
  onClose: () => void;
};

/** Corrects the stock by hand. Mount it only while it is open. */
export function AdjustDialog({ variant, onClose }: Props) {
  const { id, sku, unit, stockOnHand } = variant;
  const queryClient = useQueryClient();
  const keyFor = useIdempotencyKey();
  const schema = adjustmentSchema(stockOnHand);
  const methods = useForm<AdjustmentForm, unknown, AdjustmentValues>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: { quantityChange: "", reason: "", note: "" },
  });
  const {
    control,
    register,
    trigger,
    formState: { errors },
  } = methods;
  const [typed, reason] = useWatch({ control, name: ["quantityChange", "reason"] });
  const change = schema.shape.quantityChange.safeParse(typed);

  async function save(values: AdjustmentValues) {
    const adjustment = { variantId: id, ...values };
    try {
      const { stockAfter } = await adjustStock(adjustment, keyFor(adjustment));
      await refreshStock(queryClient);
      toast.success(`${sku}: now ${formatQuantity(stockAfter, unit)} on hand.`);
    } catch (error) {
      // someone else took some, so the quantity shown here is an old one
      if (error instanceof ApiError && error.code === "OUT_OF_STOCK") void refreshStock(queryClient);
      if (isUnclear(error)) {
        void refreshStock(queryClient);
        const known = error instanceof ApiError ? error : new ApiError(500);
        throw new ApiError(known.status, {
          code: known.code,
          requestId: known.requestId,
          message:
            "The server didn't say whether this is saved. Look at On hand now and the history before you change anything here. Sent again unchanged, it never counts twice.",
        });
      }
      throw error;
    }
  }

  return (
    <FormDialog
      title="Adjust stock"
      description={`${variant.productName} · ${variant.variantLabel}`}
      saveLabel="Save adjustment"
      methods={methods}
      confirm={({ quantityChange, reason }) => ({
        title: `Change the stock of ${sku}?`,
        description: `It goes from ${formatQuantity(stockOnHand, unit)} to ${formatQuantity(stockOnHand + quantityChange, unit)} (${signed(quantityChange)}, ${ADJUSTMENT_REASONS[reason]}). The history keeps this entry for good. A mistake is corrected with another adjustment.`,
        confirmLabel: "Change stock",
      })}
      onSave={save}
      onClose={onClose}
      onReload={async () => {
        await refreshStock(queryClient);
        onClose();
      }}
    >
      {() => (
        <>
          <div className="rounded-field bg-bg-muted p-3">
            <KeyValueList
              rows={[
                [
                  "SKU",
                  <span key="sku" className="font-mono">
                    {sku}
                  </span>,
                ],
                ["On hand now", formatQuantity(stockOnHand, unit)],
                [
                  "After this change",
                  <output key="after" className="font-semibold">
                    {change.success ? formatQuantity(stockOnHand + change.data, unit) : "—"}
                  </output>,
                ],
              ]}
            />
          </div>
          <Field
            label="Change"
            hint="With a minus to take away: -1. Without one to add: 5."
            error={errors.quantityChange?.message}
          >
            {/* the number keypad of an iPhone has no minus, so this field brings up the normal one */}
            {(attributes) => (
              <Input
                {...attributes}
                {...register("quantityChange")}
                aria-required
                autoComplete="off"
                className="max-w-40 tabular-nums"
              />
            )}
          </Field>
          <Field label="Reason" error={errors.reason?.message}>
            {(attributes) => (
              <Controller
                control={control}
                name="reason"
                render={({ field }) => (
                  <Select
                    {...attributes}
                    ref={field.ref}
                    value={field.value}
                    onValueChange={(value) => {
                      field.onChange(value);
                      if (errors.note) void trigger("note"); // only "Other" needs one
                    }}
                    onBlur={field.onBlur}
                    aria-required
                    placeholder="Choose a reason"
                    options={Object.entries(ADJUSTMENT_REASONS).map(([value, label]) => ({ value, label }))}
                  />
                )}
              />
            )}
          </Field>
          <Field label={reason === "OTHER" ? "Note" : "Note (optional)"} error={errors.note?.message}>
            {(attributes) => (
              <Textarea {...attributes} {...register("note")} aria-required={reason === "OTHER" || undefined} />
            )}
          </Field>
        </>
      )}
    </FormDialog>
  );
}
