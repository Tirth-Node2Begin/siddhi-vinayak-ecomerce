"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { FormDialog, useIdempotencyKey } from "@/components/crm/form-dialog";
import { toast } from "@/components/ui/toaster";
import { createRole } from "@/lib/crm-api";
import { refreshStaffAndRoles } from "@/lib/query-keys";
import { roleSchema, type RoleForm, type RoleValues } from "@/shared/schemas/role";
import { NameFields, PermissionFields } from "./role-fields";

/** Mount it only while it is open. */
export function AddRole({ onClose }: { onClose: () => void }) {
  const queryClient = useQueryClient();
  const keyFor = useIdempotencyKey();
  const methods = useForm<RoleForm, unknown, RoleValues>({
    resolver: zodResolver(roleSchema),
    mode: "onTouched",
    defaultValues: { name: "", description: "", permissionKeys: [] },
  });

  async function save(fields: RoleValues) {
    await createRole(fields, keyFor(fields));
    await refreshStaffAndRoles(queryClient);
    toast.success(`${fields.name} added.`);
  }

  return (
    <FormDialog
      title="Add role"
      description="Tick what people with this role can do."
      saveLabel="Add role"
      methods={methods}
      onSave={save}
      onClose={onClose}
      onReload={async () => onClose()}
    >
      {() => (
        <>
          <NameFields />
          <PermissionFields />
        </>
      )}
    </FormDialog>
  );
}
