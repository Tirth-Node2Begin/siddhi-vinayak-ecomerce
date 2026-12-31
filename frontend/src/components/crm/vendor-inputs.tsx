"use client";

import type { ReactNode } from "react";
import { Controller, useFormContext } from "react-hook-form";
import { Card, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { VendorFields } from "@/lib/crm-api";
import { STATES } from "@/shared/constants";
import type { VendorForm } from "@/shared/schemas/vendor";

/** What the form starts with: empty for a new vendor. */
export const vendorFormOf = (vendor?: VendorFields): VendorForm => ({
  name: vendor?.name ?? "",
  contactPerson: vendor?.contactPerson ?? "",
  mobile: vendor?.mobile?.replace("+91", "") ?? "",
  email: vendor?.email ?? "",
  gstin: vendor?.gstin ?? "",
  addressLine1: vendor?.addressLine1 ?? "",
  city: vendor?.city ?? "",
  stateCode: vendor?.stateCode ?? "",
  pincode: vendor?.pincode ?? "",
  notes: vendor?.notes ?? "",
});

const STATE_OPTIONS = [
  { value: "", label: "Not chosen" },
  ...Object.entries(STATES)
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label)),
];

/** Every field of a vendor, for a form inside a FormProvider. `cards`: on a page, each group in a card. */
export function VendorInputs({ cards = false }: { cards?: boolean }) {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<VendorForm>();
  const Box = cards ? Card : "div";
  const section = (title: string, children: ReactNode) => (
    <Box className="flex flex-col gap-5">
      <CardTitle>{title}</CardTitle>
      {children}
    </Box>
  );

  return (
    <>
      {section(
        "Company",
        <>
          <Field label="Name" hint="As it is on their invoice" error={errors.name?.message}>
            {(attributes) => <Input {...attributes} {...register("name")} aria-required autoComplete="off" />}
          </Field>
          <Field label="GSTIN" hint="15 letters and digits" error={errors.gstin?.message}>
            {(attributes) => (
              <Input
                {...attributes}
                {...register("gstin")}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                className="font-mono uppercase"
              />
            )}
          </Field>
        </>,
      )}
      {section(
        "Contact",
        <>
          <Field label="Contact person" error={errors.contactPerson?.message}>
            {(attributes) => <Input {...attributes} {...register("contactPerson")} autoComplete="off" />}
          </Field>
          <Field label="Mobile number" error={errors.mobile?.message}>
            {(attributes) => (
              <div className="relative">
                <span aria-hidden className="absolute top-0 left-3 leading-11 text-text-secondary">
                  +91
                </span>
                <Input
                  {...attributes}
                  {...register("mobile")}
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  className="pl-12"
                />
              </div>
            )}
          </Field>
          <Field label="Email" error={errors.email?.message}>
            {(attributes) => <Input {...attributes} {...register("email")} type="email" autoComplete="off" />}
          </Field>
        </>,
      )}
      {section(
        "Address",
        <>
          <Field label="Address" hint="Building, street and area" error={errors.addressLine1?.message}>
            {(attributes) => <Input {...attributes} {...register("addressLine1")} autoComplete="off" />}
          </Field>
          <Field label="City" error={errors.city?.message}>
            {(attributes) => <Input {...attributes} {...register("city")} autoComplete="off" />}
          </Field>
          <Field label="State" error={errors.stateCode?.message}>
            {(attributes) => (
              <Controller
                control={control}
                name="stateCode"
                render={({ field }) => (
                  <Select
                    {...attributes}
                    ref={field.ref}
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                    options={STATE_OPTIONS}
                    placeholder="Choose a state"
                  />
                )}
              />
            )}
          </Field>
          <Field label="Pincode" error={errors.pincode?.message}>
            {(attributes) => <Input {...attributes} {...register("pincode")} inputMode="numeric" autoComplete="off" />}
          </Field>
        </>,
      )}
      {section(
        "Anything else",
        <Field label="Notes" hint="Only staff can see them" error={errors.notes?.message}>
          {(attributes) => <Textarea {...attributes} {...register("notes")} />}
        </Field>,
      )}
    </>
  );
}
