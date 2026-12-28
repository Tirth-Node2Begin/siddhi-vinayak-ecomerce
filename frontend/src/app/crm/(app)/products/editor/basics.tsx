"use client";

import { Controller, useFormContext, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { FileDrop } from "@/components/ui/file-drop";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Brand, Category } from "@/lib/crm-api";
import type { ProductForm } from "@/shared/schemas/product";
import { slugify } from "./form";
import { FileLink, Section } from "./parts";
import { FILES, UploadRow, useUploads } from "./uploads";

export const UNITS = [
  { value: "PIECE", label: "Piece" },
  { value: "METRE", label: "Metre" },
  { value: "COIL", label: "Coil" },
  { value: "SET", label: "Set" },
];

const toOption = ({ id, name, isActive }: Brand) => ({ value: id, label: isActive ? name : `${name} (switched off)` });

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
    getValues,
    setValue,
    formState: { errors, defaultValues },
  } = useFormContext<ProductForm>();
  const slug = useWatch({ control, name: "slug" });
  const name = register("name");
  // one that is switched off stays only where it is already used
  const usable = (id: string | undefined) => (entry: Brand) => entry.isActive || entry.id === id;

  return (
    <Section title="Basic info" note="The same for every variant.">
      <Field label="Name" error={errors.name?.message}>
        {(attributes) => (
          <Input
            {...attributes}
            {...name}
            onChange={(event) => {
              const follows = isNew && getValues("slug") === slugify(getValues("name"));
              void name.onChange(event);
              if (follows) {
                setValue("slug", slugify(event.target.value), { shouldDirty: true, shouldValidate: !!errors.slug });
              }
            }}
            aria-required
            autoComplete="off"
          />
        )}
      </Field>
      <Field
        label="Address on the website"
        hint={
          !isNew && slug !== savedSlug
            ? "Links with the old address keep working."
            : "The end of the product's link. Small letters, digits and hyphens."
        }
        error={errors.slug?.message}
      >
        {(attributes) => (
          <Input
            {...attributes}
            {...register("slug")}
            aria-required
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            className="font-mono"
          />
        )}
      </Field>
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
            const children = parent?.children.filter(usable(saved)) ?? [];
            return (
              <>
                <Field label="Category" error={errors.categoryId?.message}>
                  {(attributes) => (
                    <Select
                      {...attributes}
                      ref={field.ref}
                      value={parent?.id ?? ""}
                      onValueChange={field.onChange}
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
                        options={[{ value: parent.id, label: `Only ${parent.name}` }, ...children.map(toOption)]}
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
