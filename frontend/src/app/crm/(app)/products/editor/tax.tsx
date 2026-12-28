"use client";

import { Controller, useFormContext } from "react-hook-form";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import type { ProductForm } from "@/shared/schemas/product";
import { Section } from "./parts";

export function Tax({ rates }: { rates: number[] }) {
  const {
    register,
    control,
    formState: { errors, defaultValues },
  } = useFormContext<ProductForm>();
  // a rate that is no longer in Settings stays where it is already used
  const saved = defaultValues?.gstRateBp;
  const all = saved == null || rates.includes(saved) ? rates : [...rates, saved].sort((a, b) => a - b);
  return (
    <Section title="Tax" note="The same for every variant.">
      <div className="grid items-start gap-5 @lg:grid-cols-2">
        <Field label="HSN code" hint="4, 6 or 8 digits" error={errors.hsnCode?.message}>
          {(attributes) => (
            <Input {...attributes} {...register("hsnCode")} aria-required inputMode="numeric" autoComplete="off" />
          )}
        </Field>
        <Field label="GST rate" hint="Another rate changes what buyers pay" error={errors.gstRateBp?.message}>
          {(attributes) => (
            <Controller
              control={control}
              name="gstRateBp"
              render={({ field }) => (
                <Select
                  {...attributes}
                  ref={field.ref}
                  value={field.value === null ? "" : String(field.value)}
                  onValueChange={(rate) => rate && field.onChange(Number(rate))} // "" would become 0%
                  onBlur={field.onBlur}
                  options={all.map((rate) => ({ value: String(rate), label: `${rate / 100}%` }))}
                  placeholder="Choose a rate"
                />
              )}
            />
          )}
        </Field>
      </div>
    </Section>
  );
}
