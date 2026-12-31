"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { FormDialog, useIdempotencyKey } from "@/components/crm/form-dialog";
import { ImageField } from "@/components/crm/image-field";
import { NameSlugFields } from "@/components/crm/name-slug-fields";
import { toast } from "@/components/ui/toaster";
import { createBrand, updateBrand, type Brand } from "@/lib/crm-api";
import { refreshCatalogue } from "@/lib/query-keys";
import { brandSchema, CATALOGUE_SLUG_MAX, type BrandForm, type BrandValues } from "@/shared/schemas/catalogue";
import { latestBrand } from "./latest-brand";

const formOf = (brand?: Brand): BrandForm => ({
  name: brand?.name ?? "",
  slug: brand?.slug ?? "",
  logo: brand?.logo ?? null,
});

type Props = {
  /** Left out: a new one */
  brand?: Brand;
  onClose: () => void;
};

/** Add or edit a brand. Mount it only while it is open. */
export function BrandFormDialog({ brand: opened, onClose }: Props) {
  const queryClient = useQueryClient();
  const keyFor = useIdempotencyKey();
  // the version that the changes are based on, whatever the list has loaded since
  const [brand, setBrand] = useState(opened);
  const methods = useForm<BrandForm, unknown, BrandValues>({
    resolver: zodResolver(brandSchema),
    mode: "onTouched",
    defaultValues: formOf(opened),
  });

  async function save({ name, slug, logo }: BrandValues) {
    const logoUploadId = logo?.uploadId ?? null;
    if (brand) {
      const change = {
        ...(name !== brand.name && { name }),
        ...(slug !== brand.slug && { slug }),
        ...(logoUploadId !== (brand.logo?.uploadId ?? null) && { logoUploadId }),
      };
      if (Object.keys(change).length === 0) return;
      await updateBrand(brand.id, { updatedAt: brand.updatedAt, ...change });
    } else {
      const fields = { name, slug, logoUploadId };
      await createBrand(fields, keyFor(fields));
    }
    await refreshCatalogue(queryClient);
    toast.success(`${name} ${brand ? "saved" : "added"}.`);
  }

  async function reload() {
    const latest = brand && (await latestBrand(queryClient, brand.id));
    if (!latest) return onClose();
    setBrand(latest);
    methods.reset(formOf(latest));
  }

  return (
    <FormDialog
      title={brand ? `Edit ${brand.name}` : "Add brand"}
      saveLabel={brand ? "Save changes" : "Add brand"}
      methods={methods}
      onSave={save}
      onClose={onClose}
      onReload={reload}
      names={{ logoUploadId: "logo" }}
    >
      {(upload) => (
        <>
          <NameSlugFields isNew={!brand} savedSlug={brand?.slug ?? ""} noun="brand" maxSlug={CATALOGUE_SLUG_MAX} />
          <Controller
            control={methods.control}
            name="logo"
            render={({ field, fieldState }) => (
              <ImageField
                {...upload}
                label="Logo"
                purpose="BRAND_LOGO"
                value={field.value}
                onChange={field.onChange}
                error={fieldState.error?.message}
              />
            )}
          />
        </>
      )}
    </FormDialog>
  );
}
