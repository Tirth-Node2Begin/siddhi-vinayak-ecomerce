"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "@/components/ui/toaster";
import { createVendor, getVendor, updateVendor, type Vendor, type VendorFields } from "@/lib/crm-api";
import { qk, refreshVendors } from "@/lib/query-keys";
import { vendorSchema, type VendorForm } from "@/shared/schemas/vendor";
import { FormDialog, useIdempotencyKey } from "./form-dialog";
import { vendorFormOf, VendorInputs } from "./vendor-inputs";

type Props = {
  /** Left out: a new one */
  vendor?: Vendor;
  onClose: () => void;
  onSaved?: (vendor: Vendor) => void;
};

/** Add or edit a vendor without leaving the page. Mount it only while it is open. */
export function VendorFormDialog({ vendor: opened, onClose, onSaved }: Props) {
  const queryClient = useQueryClient();
  const keyFor = useIdempotencyKey();
  // the version that the changes are based on, whatever the page has loaded since
  const [vendor, setVendor] = useState(opened);
  const methods = useForm<VendorForm, unknown, VendorFields>({
    resolver: zodResolver(vendorSchema),
    mode: "onTouched",
    defaultValues: vendorFormOf(opened),
  });

  async function save(fields: VendorFields) {
    let saved;
    if (vendor) {
      const change = Object.fromEntries(
        Object.entries(fields).filter(([key, value]) => value !== vendor[key as keyof VendorFields]),
      );
      if (Object.keys(change).length === 0) return;
      saved = await updateVendor(vendor.id, { updatedAt: vendor.updatedAt, ...change });
    } else {
      saved = await createVendor(fields, keyFor(fields));
    }
    onSaved?.({ isActive: true, ...vendor, ...fields, ...saved });
    await refreshVendors(queryClient);
    toast.success(`${fields.name} ${vendor ? "saved" : "added"}.`);
  }

  async function reload() {
    const latest =
      vendor &&
      (await queryClient.fetchQuery({
        queryKey: qk.crm.vendor(vendor.id),
        queryFn: () => getVendor(vendor.id),
        staleTime: 0,
      }));
    if (!latest) return onClose();
    setVendor(latest);
    methods.reset(vendorFormOf(latest));
  }

  return (
    <FormDialog
      title={vendor ? `Edit ${vendor.name}` : "Add vendor"}
      description={vendor ? undefined : "Only the name is needed. The rest can wait."}
      saveLabel={vendor ? "Save changes" : "Add vendor"}
      methods={methods}
      onSave={save}
      onClose={onClose}
      onReload={reload}
    >
      {() => <VendorInputs />}
    </FormDialog>
  );
}
