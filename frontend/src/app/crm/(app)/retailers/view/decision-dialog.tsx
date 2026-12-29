"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { SuccessButton } from "@/components/ui/success-button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toaster";
import { ApiError, toastError } from "@/lib/api-client";
import { decideRetailer, type RetailerAction, type RetailerDetail } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { RETAILER_STATUSES, type RetailerStatus } from "@/shared/constants";
import { requiredText } from "@/shared/schemas/common";

/** The words of every decision. What happens at each one: backend.md §7.11. */
export const DECISIONS: Record<
  RetailerAction,
  { action: string; danger?: boolean; description: string; done: string; reasonHint?: string }
> = {
  approve: {
    action: "Approve",
    description: "They can buy at retailer prices after they log in again. A message that tells them so is queued.",
    done: "approved",
  },
  reject: {
    action: "Reject",
    danger: true,
    description:
      "They can't buy. Only they can correct the application and send it again. A message with the reason is queued.",
    done: "rejected",
    reasonHint: "The retailer sees these words",
  },
  suspend: {
    action: "Suspend",
    danger: true,
    description: "They are signed out on every device at once and can't buy until someone reactivates them.",
    done: "suspended",
    reasonHint: "Only staff see it. The retailer doesn't",
  },
  reactivate: {
    action: "Reactivate",
    description: "They are approved again and can buy after they log in again. A message that tells them so is queued.",
    done: "reactivated",
  },
};

type Props = {
  retailer: RetailerDetail;
  action: RetailerAction;
  /** The status when the dialog was opened. The decision is about that one, whatever has arrived since. */
  from: RetailerStatus;
  /** The version of the application at that moment */
  updatedAt: string;
  open: boolean;
  onClose: () => void;
  /** Someone else was faster */
  onConflict: (error: ApiError) => void;
};

/** Asks before a decision and says what will happen. What was typed stays when it is closed and opened again. */
export function DecisionDialog({ retailer, action, from, updatedAt, open, onClose, onConflict }: Props) {
  const id = useId();
  const queryClient = useQueryClient();
  const words = DECISIONS[action];
  const needsReason = words.reasonHint !== undefined;
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(z.object({ reason: needsReason ? requiredText(500) : z.string() })),
    mode: "onTouched",
    defaultValues: { reason: "" },
  });
  const reason = useWatch({ control, name: "reason" });
  const lines = reason.split("\n");

  const show = (now: Partial<RetailerDetail>) =>
    queryClient.setQueryData<RetailerDetail | null>(qk.crm.retailer(retailer.id), (old) => old && { ...old, ...now });

  // a second click can come before the button shows that it is busy
  const sent = useRef(false);
  const decide = useMutation({
    mutationFn: (form: { reason: string }) =>
      decideRetailer(retailer.id, action, { from, updatedAt, ...(needsReason && { reason: form.reason }) }),
    onSuccess: ({ status, updatedAt }) => {
      show({ status, updatedAt });
      toast.success(`${retailer.businessName} ${words.done}.`);
      // the success button stays for its burst
      setTimeout(onClose, action === "approve" ? 900 : 0);
    },
    onError: (error) => {
      sent.current = false;
      if (!(error instanceof ApiError)) return toastError(error);
      if (error.code === "INVALID_STATUS_TRANSITION") {
        if (error.currentStatus && error.currentStatus in RETAILER_STATUSES) {
          // without the new updatedAt: nobody has read that version yet
          show({ status: error.currentStatus as RetailerStatus });
        }
        onConflict(error);
        return onClose();
      }
      if (needsReason && error.fields?.reason) {
        return setError("reason", { message: error.fields.reason }, { shouldFocus: true });
      }
      toastError(error);
      if (error.code === "FORBIDDEN") void queryClient.invalidateQueries({ queryKey: qk.crm.me() });
      // without an answer the same decision can be sent again
      if (error.status >= 400 && error.status < 500) onClose();
    },
    // after an error too: someone else may have decided
    onSettled: () => {
      for (const queryKey of [
        qk.crm.retailers(),
        qk.crm.retailer(retailer.id),
        qk.crm.customers(),
        qk.crm.customer(retailer.userId),
        qk.crm.dashboard(),
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    },
  });

  function send(form: { reason: string }) {
    if (sent.current) return;
    sent.current = true;
    decide.mutate(form);
  }

  function pick(common: string, chosen: boolean) {
    const others = lines.filter((line) => line !== common && line.trim() !== "");
    setValue("reason", (chosen ? [...others, common] : others).join("\n"), {
      shouldDirty: true,
      shouldValidate: chosen || !!errors.reason,
    });
  }

  const busy = decide.isPending || decide.isSuccess;
  const save = { type: "submit", form: id, loading: decide.isPending } as const;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !busy && onClose()}
      title={`${words.action} ${retailer.businessName}?`}
      description={words.description}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Go back
          </Button>
          {action === "approve" ? (
            <SuccessButton {...save} done={decide.isSuccess} doneLabel="Approved">
              Approve
            </SuccessButton>
          ) : (
            <Button {...save} variant={words.danger ? "danger" : "crm-action"}>
              {words.action}
            </Button>
          )}
        </>
      }
    >
      <form id={id} noValidate onSubmit={(event) => void handleSubmit(send)(event)} className="flex flex-col gap-5">
        {action === "reject" && !!retailer.rejectReasons?.length && (
          <fieldset>
            <legend className="text-sm font-semibold">Common reasons</legend>
            {retailer.rejectReasons.map((common) => (
              <Checkbox
                key={common}
                checked={lines.includes(common)}
                onCheckedChange={(chosen) => pick(common, chosen)}
                disabled={busy}
              >
                {common}
              </Checkbox>
            ))}
          </fieldset>
        )}
        {needsReason && (
          <Field label="Reason" hint={words.reasonHint} error={errors.reason?.message}>
            {(attributes) => <Textarea {...attributes} {...register("reason")} rows={4} readOnly={busy} />}
          </Field>
        )}
        {action === "reject" && (
          <div className="rounded-field bg-bg-muted p-3 text-sm">
            <p className="font-semibold">What the retailer will see</p>
            <p data-testid="preview" className="wrap-anywhere whitespace-pre-line text-text-secondary">
              {reason.trim() || "Nothing yet. Choose or write a reason."}
            </p>
          </div>
        )}
      </form>
    </Dialog>
  );
}
