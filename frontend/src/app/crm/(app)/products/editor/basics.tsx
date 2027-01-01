"use client";

import { Controller, useFormContext, useWatch } from "react-hook-form";
import { NameSlugFields } from "@/components/crm/name-slug-fields";
import { FILES, UploadRow, useUploads } from "@/components/crm/uploads";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { FileDrop } from "@/components/ui/file-drop";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { CatalogueEntry, Category } from "@/lib/crm-api";
import type { ProductForm } from "@/shared/schemas/product";
import { SELLING_MODES } from "@/shared/constants";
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
  categories: Category[];
  /** While saving: a file that is dropped now would be lost */
  disabled: boolean;
  onRunning: (change: 1 | -1) => void;
};

export function Basics({ isNew, savedSlug, categories, disabled, onRunning }: Props) {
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
      <div className="grid items-start gap-5 @md:grid-cols-2">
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
      <SellingMode />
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

function SellingMode() {
  const { register, control, formState } = useFormContext<ProductForm>();
  const mode = useWatch({ control, name: "sellingMode" });
  return (
    <div className="grid items-start gap-5 @md:grid-cols-2">
      <Field
        label="On the website"
        hint={
          mode === "REQUEST_QUOTE" ? "Buyers send a request. No price is shown." : "Buyers see the price and can order."
        }
      >
        {(attributes) => (
          <Controller
            control={control}
            name="sellingMode"
            render={({ field }) => (
              <Select
                {...attributes}
                ref={field.ref}
                value={field.value}
                onValueChange={field.onChange}
                onBlur={field.onBlur}
                options={Object.entries(SELLING_MODES).map(([value, label]) => ({ value, label }))}
              />
            )}
          />
        )}
      </Field>
      {mode === "REQUEST_QUOTE" && (
        <Field label="Lead time" hint="For example: 2 to 3 weeks" error={formState.errors.leadTime?.message}>
          {(attributes) => <Input {...attributes} {...register("leadTime")} autoComplete="off" />}
        </Field>
      )}
    </div>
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
