"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, ExternalLink, Minus, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FormProvider, useForm, type FieldPath } from "react-hook-form";
import { StickySaveBar } from "@/components/crm/sticky-save-bar";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { ApiError, isUnclear } from "@/lib/api-client";
import { getRole, updateRole, type Role, type RoleFields } from "@/lib/crm-api";
import { qk, refreshStaffAndRoles } from "@/lib/query-keys";
import { PERMISSIONS, type PermissionKey } from "@/shared/permissions";
import { roleSchema, type RoleForm, type RoleValues } from "@/shared/schemas/role";
import { Section } from "../../products/editor/parts";
import { NameFields, PermissionFields } from "../role-fields";
import { DeleteRole } from "./delete-role";

const toForm = ({ name, description, permissionKeys }: Role): RoleForm => ({
  name,
  description: description ?? "",
  permissionKeys,
});

/** In `keys` but not in `others` */
const only = (keys: PermissionKey[], others: PermissionKey[]) =>
  PERMISSIONS.filter(({ key }) => keys.includes(key) && !others.includes(key));

const isOutdated = (error: ApiError) => error.code === "VERSION_CONFLICT" || error.code === "NOT_FOUND";

/** Nothing that was typed or ticked is lost in any of these. */
function wordsFor(error: ApiError) {
  if (error.code === "VERSION_CONFLICT") {
    return "Someone else changed this role. What you chose is still here, but it can't be saved over that. Loading the latest version replaces it.";
  }
  if (error.code === "NOT_FOUND") return "This role doesn't exist any more. Someone deleted it.";
  if (error.status === 401) {
    return "You are logged out. What you chose is still here: log in again in another tab, then save.";
  }
  if (isUnclear(error)) {
    return "The server didn't say whether it is saved. What you chose is still here. Load the latest version to check, or save again.";
  }
  return error.message;
}

type Change = Partial<RoleFields>;

export function RoleEditor({ role }: { role: Role }) {
  const queryClient = useQueryClient();
  // the version that the changes are based on, whatever the page has loaded since
  const [base, setBase] = useState(role);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ApiError>();
  const [toConfirm, setToConfirm] = useState<Change>();
  const [deleting, setDeleting] = useState(false);
  const focusAfter = useRef<string>(undefined);
  // a second Enter can come before the buttons show that they are busy
  const running = useRef(false);
  const methods = useForm<RoleForm, unknown, RoleValues>({
    resolver: zodResolver(roleSchema),
    mode: "onTouched",
    defaultValues: toForm(role),
  });
  const { reset, setError, setFocus, handleSubmit } = methods;
  const { isDirty } = methods.formState;

  // Newer data, for example after the window got the focus back. Never over something that isn't saved.
  if (role.version > base.version && !isDirty && !busy) setBase(role);
  useEffect(() => reset(toForm(base)), [base, reset]);

  // the fields are locked while saving, so the focus has to wait
  useEffect(() => {
    if (busy || !focusAfter.current) return;
    if (focusAfter.current === "problem") document.getElementById("problem")?.focus();
    else setFocus(focusAfter.current as FieldPath<RoleForm>);
    focusAfter.current = undefined;
  }, [busy, problem, setFocus]);

  /** The save bar goes away, and with it the focus. */
  const keepFocus = () =>
    setTimeout(() => {
      if (document.activeElement === document.body) document.querySelector("h1")?.focus({ preventScroll: true });
    }, 300);

  async function run(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setProblem(undefined);
    try {
      await action();
      keepFocus();
    } catch (error) {
      const known = error instanceof ApiError ? error : new ApiError(500);
      if (known.code === "FORBIDDEN") void queryClient.invalidateQueries({ queryKey: qk.crm.me() });
      const fields = Object.entries(known.fields ?? {});
      for (const [field, message] of fields) setError(field as FieldPath<RoleForm>, { message });
      focusAfter.current = fields[0]?.[0] ?? "problem";
      setProblem(known);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  const save = (change: Change) =>
    run(async () => {
      const { version } = await updateRole(role.id, { version: base.version, ...change });
      setBase({ ...base, ...change, version });
      await refreshStaffAndRoles(queryClient);
      toast.success(`${change.name ?? base.name} saved.`);
    });

  const reload = () =>
    run(async () => {
      const latest = await queryClient.fetchQuery({
        queryKey: qk.crm.role(role.id),
        queryFn: () => getRole(role.id),
        staleTime: 0,
      });
      if (latest) setBase(latest); // otherwise the page says that it is gone
    });

  function check({ name, description, permissionKeys }: RoleValues) {
    const change: Change = {
      ...(name !== base.name && { name }),
      ...(description !== base.description && { description }),
      ...(permissionKeys.join() !== base.permissionKeys.join() && { permissionKeys }),
    };
    if (Object.keys(change).length === 0) return reset();
    if (change.permissionKeys) setToConfirm(change);
    else void save(change);
  }

  const next = toConfirm?.permissionKeys ?? base.permissionKeys;
  const active = role.activeStaffCount;
  return (
    <FormProvider {...methods}>
      <form noValidate onSubmit={(event) => void handleSubmit(check)(event)}>
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4 pb-4">
          {problem && (
            <Card id="problem" role="alert" tabIndex={-1} className="flex flex-col items-start gap-3">
              <p className="flex items-start gap-2">
                <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
                {wordsFor(problem)}
              </p>
              {problem.requestId && (
                <p className="text-xs text-text-secondary">
                  Reference <span className="font-mono">{problem.requestId}</span>
                </p>
              )}
              {(isOutdated(problem) || isUnclear(problem)) && (
                <Button onClick={() => void reload()}>Load the latest version</Button>
              )}
              {problem.status === 401 && (
                <a href="/crm/login/" target="_blank" rel="noreferrer" className={buttonClass()}>
                  <ExternalLink aria-hidden className="size-4" />
                  Log in in another tab
                </a>
              )}
            </Card>
          )}
          <Section title="Details">
            <NameFields />
          </Section>
          <Section title="Permissions" note="A change works from the next step of everyone who has this role.">
            <PermissionFields />
          </Section>
          <Section title="Delete this role" note="Only possible when nobody has it, deactivated staff included.">
            <Button className="self-start" onClick={() => setDeleting(true)}>
              Delete role
            </Button>
          </Section>
        </fieldset>
        {isDirty && (
          <StickySaveBar
            saveLabel="Save role"
            saving={busy}
            onDiscard={() => {
              reset();
              setProblem(undefined);
              keepFocus();
            }}
          />
        )}
      </form>
      {toConfirm && (
        <ConfirmDialog
          open
          onOpenChange={() => setToConfirm(undefined)}
          title={`Change what ${toConfirm.name ?? base.name} can do?`}
          description={
            active === 0
              ? "No active staff member has this role now."
              : `${active === 1 ? "1 active staff member has" : `${active.toLocaleString("en-IN")} active staff members have`} this role. It works from their next step, without a new login.`
          }
          confirmLabel="Save role"
          onConfirm={() => {
            setToConfirm(undefined);
            void save(toConfirm);
          }}
        >
          <div className="flex flex-col gap-4">
            <Changes title="Added" icon={Plus} permissions={only(next, base.permissionKeys)} />
            <Changes title="Removed" icon={Minus} permissions={only(base.permissionKeys, next)} />
          </div>
        </ConfirmDialog>
      )}
      {deleting && <DeleteRole role={role} onClose={() => setDeleting(false)} />}
    </FormProvider>
  );
}

type ChangesProps = { title: string; icon: typeof Plus; permissions: { key: string; label: string }[] };

function Changes({ title, icon: Icon, permissions }: ChangesProps) {
  if (permissions.length === 0) return null;
  return (
    <section aria-label={title}>
      <h3 className="mb-1 text-sm font-semibold">{title}</h3>
      <ul className="flex flex-col gap-1.5 rounded-field bg-bg-muted p-3 text-sm">
        {permissions.map(({ key, label }) => (
          <li key={key} className="flex items-start gap-2">
            <Icon aria-hidden className="mt-0.5 size-4 shrink-0" />
            {label}
          </li>
        ))}
      </ul>
    </section>
  );
}
