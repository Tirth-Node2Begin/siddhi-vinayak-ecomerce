"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, CircleAlert, LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { Logo } from "@/components/crm/logo";
import { firstPage } from "@/components/crm/menu";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field } from "@/components/ui/field";
import { toast } from "@/components/ui/toaster";
import { useMe } from "@/hooks/use-permissions";
import { ApiError, isUnclear } from "@/lib/api-client";
import { changePassword } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { passwordChangeSchema, type PasswordChangeForm } from "@/shared/schemas/staff";
import { PasswordInput } from "./password-input";

const EMPTY: PasswordChangeForm = { currentPassword: "", newPassword: "", confirmation: "" };

export function ChangePassword() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const forced = !!me?.mustChangePassword;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError>();
  const sent = useRef(false); // a second Enter can come before the button shows that it is busy
  const {
    register,
    handleSubmit,
    reset,
    setError: setFieldError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(passwordChangeSchema), mode: "onTouched", defaultValues: EMPTY });

  // not where the request fails: the fields are still locked there, and a locked one can't get the focus
  useEffect(() => {
    Object.entries(error?.fields ?? {}).forEach(([field, message], index) =>
      setFieldError(field as keyof PasswordChangeForm, { message }, { shouldFocus: index === 0 }),
    );
  }, [error, setFieldError]);

  // not a mutation: its cache would keep the passwords
  async function save({ currentPassword, newPassword }: PasswordChangeForm) {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    setError(undefined);
    try {
      const account = await changePassword(currentPassword, newPassword);
      // an older answer that is still on its way would say again that the password must be changed
      await queryClient.cancelQueries({ queryKey: qk.crm.me() });
      queryClient.setQueryData(qk.crm.me(), account);
      reset(EMPTY);
      toast.success("Password changed.");
      router.replace(firstPage(account.permissions).href);
    } catch (reason) {
      const known = reason instanceof ApiError ? reason : new ApiError(500);
      setError(
        isUnclear(reason)
          ? new ApiError(known.status, {
              message:
                "The answer got lost, so your password may have been changed. If the old one doesn't work any more, use the new one.",
              requestId: known.requestId,
            })
          : known,
      );
      // the login has ended, which leads to the login page, or the password was changed after all and the CRM is open now
      if (known.status === 401 || isUnclear(reason)) void queryClient.invalidateQueries({ queryKey: qk.crm.me() });
    } finally {
      sent.current = false;
      setBusy(false);
    }
  }

  if (!me) return null;
  const back = !forced && firstPage(me.permissions);
  return (
    <Card className="p-5 md:p-8">
      <header className="mb-6">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <Logo />
          <Link href="/crm/login/?logout=1" className={buttonClass({ variant: "ghost", size: "sm" })}>
            <LogOut aria-hidden className="size-4" />
            Log out
          </Link>
        </div>
        <p className="mb-2 text-sm text-text-secondary">
          Signed in as <strong className="font-semibold wrap-anywhere text-text">{me.name}</strong>
        </p>
        <h1 className="text-2xl/7.5 font-bold md:text-[28px]/8.5">
          {forced ? "Choose a new password" : "Change password"}
        </h1>
        <p className="mt-2 text-sm text-text-secondary">
          {forced
            ? "Replace your temporary password to continue to the CRM."
            : "You stay logged in here. All your other devices are signed out."}
        </p>
      </header>
      {/* post: if the script hasn't started yet, the passwords must not end up in the address */}
      <form method="post" noValidate onSubmit={(event) => void handleSubmit(save)(event)}>
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-5">
          <Field label={forced ? "Temporary password" : "Current password"} error={errors.currentPassword?.message}>
            {(attributes) => (
              <PasswordInput
                {...attributes}
                {...register("currentPassword")}
                what={forced ? "temporary password" : "current password"}
                autoComplete="current-password"
              />
            )}
          </Field>
          <Field
            label="New password"
            hint="At least 8 characters. Not a common one like qwerty123"
            error={errors.newPassword?.message}
          >
            {(attributes) => (
              <PasswordInput
                {...attributes}
                {...register("newPassword")}
                what="new password"
                autoComplete="new-password"
              />
            )}
          </Field>
          <Field label="New password again" error={errors.confirmation?.message}>
            {(attributes) => (
              <PasswordInput
                {...attributes}
                {...register("confirmation")}
                what="repeated password"
                autoComplete="new-password"
              />
            )}
          </Field>
          {error && !error.fields && (
            <div role="alert" className="flex flex-col gap-2 rounded-field bg-bg-muted p-3 text-sm">
              <p className="flex items-start gap-2">
                <CircleAlert aria-hidden className="size-5 shrink-0 text-danger" />
                {error.message}
              </p>
              {error.requestId && (
                <p className="text-xs text-text-secondary">
                  Reference <span className="font-mono">{error.requestId}</span>
                </p>
              )}
            </div>
          )}
        </fieldset>
        <Button type="submit" variant="crm-action" loading={busy} className="mt-5 w-full">
          {forced ? "Save and continue" : "Change password"}
        </Button>
      </form>
      {back && back.href !== "/crm/account/" && (
        <div className="mt-3 text-center">
          <Link href={back.href} className={buttonClass({ variant: "ghost", size: "sm" })}>
            <ArrowLeft aria-hidden className="size-4" />
            Back to {back.label}
          </Link>
        </div>
      )}
    </Card>
  );
}
