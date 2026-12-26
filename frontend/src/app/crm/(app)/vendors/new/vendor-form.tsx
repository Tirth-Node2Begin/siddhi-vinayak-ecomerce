"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { Controller, useForm } from "react-hook-form";
import type { z } from "zod";
import { StickySaveBar } from "@/components/crm/sticky-save-bar";
import { Card, CardTitle } from "@/components/ui/card";
import { Field, fieldClass, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { cn } from "@/lib/cn";
import { addVendor } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { STATES } from "@/shared/constants";
import { vendorSchema, type VendorForm as Values } from "@/shared/schemas/vendor";

const EMPTY: Values = {
  name: "",
  contactPerson: "",
  mobile: "",
  email: "",
  gstin: "",
  addressLine1: "",
  city: "",
  stateCode: "",
  pincode: "",
  notes: "",
};

const STATE_OPTIONS = [
  { value: "", label: "Not chosen" },
  ...Object.entries(STATES)
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label)),
];

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <Card className="flex flex-col gap-5">
    <CardTitle>{title}</CardTitle>
    {children}
  </Card>
);

export function VendorForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isDirty },
  } = useForm<Values, unknown, z.output<typeof vendorSchema>>({
    resolver: zodResolver(vendorSchema),
    mode: "onTouched",
    defaultValues: EMPTY,
  });
  const save = useMutation({
    mutationFn: addVendor,
    onSuccess: async (_, vendor) => {
      await queryClient.invalidateQueries({ queryKey: qk.crm.vendors() });
      toast.success(`${vendor.name} added.`);
      router.push("/crm/vendors/");
    },
    onError: () => toast.error("Couldn't save the vendor. Check your connection and try again."),
  });

  return (
    <form noValidate onSubmit={handleSubmit((vendor) => save.mutate(vendor))} className="max-w-180">
      <fieldset disabled={save.isPending} className="flex flex-col gap-4 pb-4">
        <Section title="Company">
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
        </Section>
        <Section title="Contact">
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
        </Section>
        <Section title="Address">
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
        </Section>
        <Section title="Anything else">
          <Field label="Notes" hint="Only staff can see them" error={errors.notes?.message}>
            {(attributes) => (
              <textarea {...attributes} {...register("notes")} rows={3} className={cn(fieldClass, "block py-2.5")} />
            )}
          </Field>
        </Section>
      </fieldset>
      {isDirty && <StickySaveBar saveLabel="Save vendor" saving={save.isPending} onDiscard={() => reset()} />}
    </form>
  );
}
