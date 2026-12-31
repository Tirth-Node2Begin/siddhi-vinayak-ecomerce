"use client";

import { useState } from "react";
import { usePermissions } from "@/hooks/use-permissions";
import { getVendors, type Vendor } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { Lookup, type LookupProps } from "./lookup";
import { VendorFormDialog } from "./vendor-form-dialog";

export type VendorChoice = Pick<Vendor, "id" | "name" | "gstin" | "isActive">;

/** Chooses an active vendor, or adds one without leaving the form around it. `onChange` runs for both. */
export function VendorPicker(props: LookupProps<VendorChoice>) {
  const { can } = usePermissions();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <Lookup<VendorChoice>
        {...props}
        placeholder="Search by business, contact, phone or GSTIN"
        queryKey={(search) => qk.crm.vendors({ ...search, active: true })}
        queryFn={(search) => getVendors({ ...search, active: true })}
        text={(vendor) => vendor.name}
        option={(vendor) => (
          <>
            {vendor.name}
            {vendor.gstin && <span className="block font-mono text-xs text-text-secondary">{vendor.gstin}</span>}
          </>
        )}
        none="No active vendor matches."
        action={can("purchases.manage") ? { label: "Add new vendor", onSelect: () => setAdding(true) } : undefined}
      />
      {adding && <VendorFormDialog onClose={() => setAdding(false)} onSaved={props.onChange} />}
    </>
  );
}
