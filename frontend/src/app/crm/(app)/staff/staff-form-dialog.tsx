"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { FormDialog } from "@/components/crm/form-dialog";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { toast } from "@/components/ui/toaster";
import { useMe } from "@/hooks/use-permissions";
import { ApiError, isUnclear } from "@/lib/api-client";
import { createStaff, getRoles, getStaffMember, updateStaff, type StaffFields, type StaffMember } from "@/lib/crm-api";
import { qk, refreshStaffAndRoles } from "@/lib/query-keys";
import { staffChangesSchema, staffSchema, type StaffForm } from "@/shared/schemas/staff";
import type { TemporaryPassword } from "./temporary-password-dialog";

type Props = { onClose: () => void } & (
  { member: StaffMember; onAdded?: undefined } | { member?: undefined; onAdded: (temporary: TemporaryPassword) => void }
);

const formOf = (member?: StaffMember): StaffForm => ({
  name: member?.name ?? "",
  email: member?.email ?? "",
  mobile: member?.mobile?.replace("+91", "") ?? "",
  roleId: member?.role.id ?? "",
});

/** Adds a staff member or edits one. Mount it only while it is open. */
export function StaffFormDialog({ member: opened, onClose, onAdded }: Props) {
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const roles = useQuery({ queryKey: qk.crm.roles(), queryFn: getRoles });
  // the version that the changes are based on, whatever the page has loaded since
  const [member, setMember] = useState(opened);
  const methods = useForm<StaffForm, unknown, StaffFields & { email?: string }>({
    resolver: zodResolver(opened ? staffChangesSchema : staffSchema) as never,
    mode: "onTouched",
    defaultValues: formOf(opened),
  });
  const {
    register,
    control,
    formState: { errors },
  } = methods;
  const roleId = useWatch({ control, name: "roleId" });

  async function add(fields: StaffFields & { email: string }) {
    let password;
    try {
      // not a mutation: its cache would keep the password
      password = (await createStaff(fields)).temporaryPassword;
    } catch (error) {
      if (!isUnclear(error)) throw error;
      void refreshStaffAndRoles(queryClient);
      throw new ApiError(0, {
        message: `The answer got lost, so ${fields.name} may have been added already. Look in the list. If they are there, open them and use Reset password to get a password.`,
        requestId: error instanceof ApiError ? error.requestId : undefined,
      });
    }
    onAdded?.({ name: fields.name, email: fields.email, password });
    void refreshStaffAndRoles(queryClient); // the password doesn't wait for it
  }

  async function edit(id: string, before: StaffMember, fields: StaffFields) {
    const change = {
      ...(fields.name !== before.name && { name: fields.name }),
      ...(fields.mobile !== before.mobile && { mobile: fields.mobile }),
      ...(fields.roleId !== before.role.id && { roleId: fields.roleId }),
    };
    if (Object.keys(change).length === 0) return;
    await updateStaff(id, { updatedAt: before.updatedAt, ...change });
    await refreshStaffAndRoles(queryClient);
    toast.success(`${fields.name} saved.`);
  }

  async function reload() {
    const latest =
      member &&
      (await queryClient.fetchQuery({
        queryKey: qk.crm.staffMember(member.id),
        queryFn: () => getStaffMember(member.id),
        staleTime: 0,
      }));
    if (!latest) return onClose();
    setMember(latest);
    methods.reset(formOf(latest));
  }

  const isSelf = !!member && member.id === me?.id;
  const options = (roles.data ?? []).filter((role) => role.canAssign || role.id === member?.role.id);
  const newRole = member && roleId !== member.role.id && options.find((role) => role.id === roleId);
  return (
    <FormDialog
      title={member ? `Edit ${member.name}` : "Add staff"}
      description={member ? undefined : "You get a temporary password to give to them."}
      saveLabel={member ? "Save changes" : "Add staff"}
      methods={methods}
      confirm={
        newRole
          ? () => ({
              title: `Give ${member.name} the role ${newRole.name}?`,
              description:
                "They are signed out on every device at once. After they log in again they have the rights of the new role.",
              confirmLabel: "Change role",
            })
          : undefined
      }
      onSave={(fields) => (member ? edit(member.id, member, fields) : add(fields as StaffFields & { email: string }))}
      onClose={onClose}
      onReload={reload}
    >
      {() => (
        <>
          <Field label="Name" error={errors.name?.message}>
            {(attributes) => <Input {...attributes} {...register("name")} aria-required autoComplete="off" />}
          </Field>
          {member ? (
            <div className="flex flex-col gap-1.5 text-sm">
              <p className="font-semibold">Email</p>
              <p className="wrap-anywhere">{member.email}</p>
              <p className="text-text-muted">They log in with it, so it can&apos;t be changed.</p>
            </div>
          ) : (
            <Field label="Email" hint="They log in with it. It can't be changed later" error={errors.email?.message}>
              {(attributes) => (
                <Input {...attributes} {...register("email")} type="email" aria-required autoComplete="off" />
              )}
            </Field>
          )}
          <Field label="Mobile number" hint="Not needed" error={errors.mobile?.message}>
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
          {isSelf ? (
            <div className="flex flex-col gap-1.5 text-sm">
              <p className="font-semibold">Role</p>
              <p>{member.role.name}</p>
              <p className="text-text-muted">You can&apos;t change your own role.</p>
            </div>
          ) : (
            <Field
              label="Role"
              hint={
                roles.isError
                  ? "Couldn't load the roles. Close this and try again."
                  : options.length < (roles.data?.length ?? 0)
                    ? "Only roles whose permissions you all have yourself"
                    : undefined
              }
              error={errors.roleId?.message}
            >
              {(attributes) => (
                <Controller
                  control={control}
                  name="roleId"
                  render={({ field }) => (
                    <Select
                      {...attributes}
                      ref={field.ref}
                      value={field.value}
                      onValueChange={field.onChange}
                      onBlur={field.onBlur}
                      options={options.map(({ id, name }) => ({ value: id, label: name }))}
                      placeholder={roles.isPending ? "Loading the roles…" : "Choose a role"}
                    />
                  )}
                />
              )}
            </Field>
          )}
        </>
      )}
    </FormDialog>
  );
}
