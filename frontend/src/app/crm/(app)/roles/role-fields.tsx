"use client";

import { CircleAlert } from "lucide-react";
import { Controller, useFormContext } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Input } from "@/components/ui/field";
import { usePermissions } from "@/hooks/use-permissions";
import { PERMISSIONS, type PermissionKey } from "@/shared/permissions";
import type { RoleForm } from "@/shared/schemas/role";

/** The permissions by module, both in the order of PERMISSIONS. */
export const MODULES = [...new Set(PERMISSIONS.map(({ module }) => module))].map((name) => ({
  name,
  permissions: PERMISSIONS.filter(({ module }) => module === name),
}));

export function NameFields() {
  const {
    register,
    formState: { errors },
  } = useFormContext<RoleForm>();
  return (
    <>
      <Field label="Name" error={errors.name?.message}>
        {(attributes) => <Input {...attributes} {...register("name")} aria-required autoComplete="off" />}
      </Field>
      <Field label="Description" hint="Optional. What people with this role do." error={errors.description?.message}>
        {(attributes) => <Input {...attributes} {...register("description")} autoComplete="off" />}
      </Field>
    </>
  );
}

/** A checkbox for each permission. The ones this person doesn't have are off: nobody can give more than they have. */
export function PermissionFields() {
  const { control } = useFormContext<RoleForm>();
  const { can } = usePermissions();
  return (
    <Controller
      control={control}
      name="permissionKeys"
      render={({ field: { ref, value, onChange }, fieldState: { error } }) => {
        const toggle = (key: PermissionKey, checked: boolean) =>
          onChange(
            PERMISSIONS.map((permission) => permission.key).filter((other) =>
              other === key ? checked : value.includes(other),
            ),
          );
        return (
          <div ref={ref} tabIndex={-1} role="group" aria-label="Permissions" className="@container">
            {error && (
              <p role="alert" className="mb-4 flex items-center gap-1.5 text-sm text-danger">
                <CircleAlert aria-hidden className="size-4 shrink-0" />
                {error.message}
              </p>
            )}
            <div className="grid gap-x-10 gap-y-6 @2xl:grid-cols-2">
              {MODULES.map((module) => (
                <fieldset key={module.name} className="min-w-0">
                  <legend className="mb-1 text-sm font-semibold">{module.name}</legend>
                  {module.permissions.map(({ key, label, description }) => {
                    const checked = value.includes(key);
                    return (
                      <Checkbox
                        key={key}
                        checked={checked}
                        disabled={!can(key) && !checked}
                        onCheckedChange={(next) => toggle(key, next)}
                        description={
                          can(key) ? description : `${description} You can't give it: you don't have it yourself.`
                        }
                      >
                        {label}
                      </Checkbox>
                    );
                  })}
                </fieldset>
              ))}
            </div>
          </div>
        );
      }}
    />
  );
}
