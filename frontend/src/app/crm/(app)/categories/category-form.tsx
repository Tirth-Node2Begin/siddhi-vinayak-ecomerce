"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Controller, useForm, useWatch } from "react-hook-form";
import { FormDialog, useIdempotencyKey } from "@/components/crm/form-dialog";
import { ImageField } from "@/components/crm/image-field";
import { NameSlugFields } from "@/components/crm/name-slug-fields";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toaster";
import { ApiError } from "@/lib/api-client";
import { createCategory, updateCategory, type Category, type Subcategory } from "@/lib/crm-api";
import { refreshCatalogue } from "@/lib/query-keys";
import {
  CATALOGUE_SLUG_MAX,
  categorySchema,
  type CategoryForm as Form,
  type CategoryValues,
} from "@/shared/schemas/catalogue";
import { changedFields, fieldsOf } from "./tree";

type Props = {
  categories: Category[];
  /** As it was when the form was opened. Without it a new one is added. */
  category?: Subcategory;
  /** Chosen already in a new one */
  parentId?: string;
  onClose: () => void;
  onReload: () => Promise<void>;
};

export function CategoryForm({ categories, category, parentId = "", onClose, onReload }: Props) {
  const queryClient = useQueryClient();
  const keyFor = useIdempotencyKey();
  const savedParent = category?.parentId ?? "";
  const methods = useForm<Form, unknown, CategoryValues>({
    resolver: zodResolver(categorySchema),
    mode: "onTouched",
    defaultValues: {
      name: category?.name ?? "",
      slug: category?.slug ?? "",
      parentId: category ? savedParent : parentId,
      description: category?.description ?? "",
      image: category?.image ?? null,
      sortOrder: String(category?.sortOrder ?? 0),
    },
  });
  const {
    control,
    register,
    formState: { errors },
  } = methods;

  const [name, chosen] = useWatch({ control, name: ["name", "parentId"] });
  const locked = categories.some(({ id, children }) => id === category?.id && children.length > 0);
  const parents = categories.filter(({ id, isActive }) => id !== category?.id && (isActive || id === savedParent));

  function whereItGoes() {
    if (locked) return "This category has subcategories, so it has to stay at the top level.";
    if (chosen === savedParent) return undefined;
    const parent = categories.find(({ id }) => id === chosen);
    if (chosen && !parent) return "The chosen category no longer exists. Choose another one.";
    const path = parent ? `${parent.name} › ${name.trim() || "…"}` : `${name.trim() || "…"}, at the top level`;
    const moving = category ? category.productCount + category.archivedCount : 0;
    const products = moving === 1 ? "Its product moves" : `Its ${moving.toLocaleString("en-IN")} products move`;
    return `It will be: ${path}.${moving > 0 ? ` ${products} with it.` : ""}`;
  }

  async function save({ image, ...values }: CategoryValues) {
    const fields = {
      ...values,
      parentId: values.parentId || null,
      description: values.description || null,
      imageUploadId: image?.uploadId ?? null,
    };
    try {
      if (category) {
        const changed = changedFields(fieldsOf(category), fields);
        if (Object.keys(changed).length === 0) return;
        await updateCategory(category.id, { ...changed, updatedAt: category.updatedAt });
      } else {
        await createCategory(fields, keyFor(fields));
      }
    } catch (error) {
      // the parents to choose from are out of date
      if (error instanceof ApiError && error.fields?.parentId) void refreshCatalogue(queryClient);
      throw error;
    }
    await refreshCatalogue(queryClient);
    toast.success(`${fields.name} ${category ? "saved" : "added"}.`);
  }

  return (
    <FormDialog
      title={category ? `Edit ${category.name}` : parentId ? "Add subcategory" : "Add category"}
      saveLabel={category ? "Save changes" : parentId ? "Add subcategory" : "Add category"}
      methods={methods}
      onSave={save}
      onClose={onClose}
      onReload={onReload}
      names={{ imageUploadId: "image" }}
    >
      {(upload) => (
        <>
          <NameSlugFields
            isNew={!category}
            savedSlug={category?.slug ?? ""}
            noun="category"
            maxSlug={CATALOGUE_SLUG_MAX}
          />
          <Field label="Parent category" hint={whereItGoes()} error={errors.parentId?.message}>
            {(attributes) => (
              <Controller
                control={control}
                name="parentId"
                render={({ field }) => (
                  <Select
                    {...attributes}
                    ref={field.ref}
                    value={field.value}
                    onValueChange={field.onChange}
                    onBlur={field.onBlur}
                    disabled={locked && chosen === savedParent}
                    placeholder={chosen ? "Choose a parent" : "Top level"}
                    options={[
                      { value: "", label: "Top level" },
                      ...parents.map((parent) => ({
                        value: parent.id,
                        label: parent.isActive ? parent.name : `${parent.name} (inactive)`,
                      })),
                    ]}
                  />
                )}
              />
            )}
          </Field>
          <Field label="Description (optional)" error={errors.description?.message}>
            {(attributes) => <Textarea {...attributes} {...register("description")} />}
          </Field>
          <Controller
            control={control}
            name="image"
            render={({ field, fieldState }) => (
              <ImageField
                {...upload}
                label="Photo"
                purpose="CATEGORY_IMAGE"
                value={field.value}
                onChange={field.onChange}
                error={fieldState.error?.message}
              />
            )}
          />
          <Field label="Display order" hint="Smaller numbers come first." error={errors.sortOrder?.message}>
            {(attributes) => (
              <Input
                {...attributes}
                {...register("sortOrder")}
                aria-required
                inputMode="numeric"
                autoComplete="off"
                className="max-w-32 tabular-nums"
              />
            )}
          </Field>
        </>
      )}
    </FormDialog>
  );
}
