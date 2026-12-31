"use client";

import { Controller, useFormContext, useWatch } from "react-hook-form";
import { NameSlugFields } from "@/components/crm/name-slug-fields";
import { FILES, UploadRow, useUploads } from "@/components/crm/uploads";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { FileDrop } from "@/components/ui/file-drop";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Brand, CatalogueEntry, Category } from "@/lib/crm-api";
import type { ProductForm } from "@/shared/schemas/product";
import { FileLink, Section } from "./parts";

export const UNITS = [
  { value: "PIECE", label: "Piece" },
  { value: "METRE", label: "Metre" },
  { value: "COIL", label: "Coil" },
  { value: "SET", label: "Set" },
];

const toOption = ({ id, name, isActive }: CatalogueEntry) => ({
  value: id,
  label: isActive ? name : `${name} (inactive)`,
});

type Props = {
  /** The address follows the name until the draft exists or someone writes their own */
  isNew: boolean;
  savedSlug: string;
  brands: Brand[];
  categories: Category[];
  /** While saving: a file that is dropped now would be lost */
  disabled: boolean;
  onRunning: (change: 1 | -1) => void;
};

export function Basics({ isNew, savedSlug, brands, categories, disabled, onRunning }: Props) {
  const {
    register,
    control,
    formState: { errors, defaultValues },
  } = useFormContext<ProductForm>();
  // an inactive one stays only where it is already used
  const usable = (id: string | undefined) => (entry: CatalogueEntry) => entry.isActive || entry.id === id;

  return (
    <Section title="Basic info" note="The same for every variant.">
      <NameSlugFields isNew={isNew} savedSlug={savedSlug} noun="product" maxSlug={220} />
      {/* the subcategory isn't always there */}
      <div className="grid items-start gap-5 @md:grid-cols-2 @md:@max-2xl:[&>:nth-child(3)]:col-span-2 @2xl:has-[>:nth-child(3)]:grid-cols-3">
        <Field label="Brand" error={errors.brandId?.message}>
          {(attributes) => (
            <Controller
              control={control}
              name="brandId"
              render={({ field }) => (
                <Select
                  {...attributes}
                  ref={field.ref}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  options={brands.filter(usable(defaultValues?.brandId)).map(toOption)}
                  placeholder="Choose a brand"
                />
              )}
            />
          )}
        </Field>
        <Controller
          control={control}
          name="categoryId"
          render={({ field }) => {
            const saved = defaultValues?.categoryId;
            const parent = categories.find(
              ({ id, children }) => id === field.value || children.some((child) => child.id === field.value),
            );
            // the server refuses everything below an inactive parent too, except what the product already has
            const inUse = (entry: CatalogueEntry) => (parent?.isActive ? usable(saved)(entry) : entry.id === saved);
            const children = parent?.children.filter(inUse) ?? [];
            const choose = (id: string) =>
              field.onChange(usable(saved)(categories.find((entry) => entry.id === id)!) ? id : saved);
            return (
              <>
                <Field label="Category" error={errors.categoryId?.message}>
                  {(attributes) => (
                    <Select
                      {...attributes}
                      ref={field.ref}
                      value={parent?.id ?? ""}
                      onValueChange={choose}
                      onBlur={field.onBlur}
                      options={categories
                        .filter((entry) => usable(saved)(entry) || entry.children.some(({ id }) => id === saved))
                        .map(toOption)}
                      placeholder="Choose a category"
                    />
                  )}
                </Field>
                {parent && children.length > 0 && (
                  <Field label="Subcategory">
                    {(attributes) => (
                      <Select
                        {...attributes}
                        value={field.value}
                        onValueChange={field.onChange}
                        options={[
                          ...(usable(saved)(parent) ? [{ value: parent.id, label: `Only ${parent.name}` }] : []),
                          ...children.map(toOption),
                        ]}
                      />
                    )}
                  </Field>
                )}
              </>
            );
          }}
        />
      </div>
      <div className="grid items-start gap-5 @md:grid-cols-2">
        <Field label="Model number" error={errors.modelNumber?.message}>
          {(attributes) => <Input {...attributes} {...register("modelNumber")} autoComplete="off" />}
        </Field>
        <Field label="Sold by the" error={errors.unit?.message}>
          {(attributes) => (
            <Controller
              control={control}
              name="unit"
              render={({ field }) => (
                <Select
                  {...attributes}
                  ref={field.ref}
                  value={field.value}
                  onValueChange={field.onChange}
                  onBlur={field.onBlur}
                  options={UNITS}
                />
              )}
            />
          )}
        </Field>
      </div>
      <Field label="Short description" hint="One or two sentences" error={errors.shortDescription?.message}>
        {(attributes) => <Textarea {...attributes} {...register("shortDescription")} rows={2} />}
      </Field>
      <Field label="Full description" error={errors.description?.message}>
        {(attributes) => <Textarea {...attributes} {...register("description")} rows={5} />}
      </Field>
      <Datasheet disabled={disabled} onRunning={onRunning} />
    </Section>
  );
}

function Datasheet({ disabled, onRunning }: Pick<Props, "disabled" | "onRunning">) {
  const { control, setValue, getFieldState, formState } = useFormContext<ProductForm>();
  const datasheet = useWatch({ control, name: "datasheet" });
  const { error } = getFieldState("datasheet", formState);
  const change = (value: ProductForm["datasheet"]) =>
    setValue("datasheet", value, { shouldDirty: true, shouldValidate: true });
  const { uploads, add, retry, remove } = useUploads("PRODUCT_DATASHEET", {
    onDone: (file, result) => change({ ...result, name: file.name }),
    onRunning,
  });
  return (
    <div role="group" aria-label="Datasheet" className="flex flex-col gap-2">
      <p className="text-sm font-semibold">Datasheet</p>
      {datasheet && (
        <div className="flex flex-wrap items-center gap-2">
          <FileLink url={datasheet.url} name={datasheet.name} />
          <Button
            variant="ghost"
            onClick={() => {
              change(null);
              document.getElementById("datasheet")?.focus(); // this button goes away
            }}
          >
            Remove datasheet
          </Button>
        </div>
      )}
      {uploads.length > 0 && (
        <ul>
          {uploads.map((upload) => (
            <UploadRow
              key={upload.key}
              upload={upload}
              onRetry={() => retry(upload)}
              onRemove={() => remove(upload.key)}
            />
          ))}
        </ul>
      )}
      <FileDrop
        id="datasheet"
        label={datasheet ? "Replace datasheet" : "Add datasheet"}
        hint={FILES.PRODUCT_DATASHEET.hint}
        accept={FILES.PRODUCT_DATASHEET.accept}
        disabled={disabled}
        onFiles={(files) => {
          uploads.forEach(({ key }) => remove(key)); // only the last one chosen counts
          add(files, 1);
        }}
      />
      {error?.message && (
        <p role="alert" className="text-sm text-danger">
          {error.message}
        </p>
      )}
    </div>
  );
}
