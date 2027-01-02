"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toaster";
import { ApiError, toastError } from "@/lib/api-client";
import { cancelOrder, type OrderDetail } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import type { OrderStatus } from "@/shared/constants";
import { requiredText } from "@/shared/schemas/common";

const SCHEMA = z.object({ reason: requiredText(300) });

type Props = { order: OrderDetail; from: OrderStatus; open: boolean; onClose: () => void };

/** Asks for the reason first, because a cancelled order can't be opened again. */
export function CancelDialog({ order, from, open, onClose }: Props) {
  const id = useId();
  const queryClient = useQueryClient();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm({ resolver: zodResolver(SCHEMA), mode: "onTouched", defaultValues: { reason: "" } });

  const cancel = useMutation({
    mutationFn: ({ reason }: { reason: string }) => cancelOrder(order.id, { from, reason }),
    onSuccess: () => {
      toast.success(`Order ${order.orderNumber} cancelled.`);
      onClose();
    },
    onError: (error) => {
      if (error instanceof ApiError && error.fields?.reason) {
        return setError("reason", { message: error.fields.reason }, { shouldFocus: true });
      }
      toastError(error);
      if (error instanceof ApiError && error.code === "INVALID_STATUS_TRANSITION") onClose();
    },
    // after an error too: someone else may have moved it. The goods are back in stock.
    onSettled: () =>
      Promise.all(
        [qk.crm.order(order.id), qk.crm.orders(), qk.crm.dashboard(), qk.crm.inventory()].map((queryKey) =>
          queryClient.invalidateQueries({ queryKey }),
        ),
      ),
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !cancel.isPending && onClose()}
      title={`Cancel order ${order.orderNumber}?`}
      description="The goods go back into stock. A cancelled order can’t be opened again."
      footer={
        <>
          <Button onClick={onClose} disabled={cancel.isPending}>
            Keep order
          </Button>
          <Button type="submit" form={id} variant="danger" loading={cancel.isPending}>
            Cancel order
          </Button>
        </>
      }
    >
      <form id={id} noValidate onSubmit={handleSubmit((form) => cancel.mutate(form))}>
        <Field label="Reason" hint="The buyer sees these words" error={errors.reason?.message}>
          {(attributes) => <Textarea {...attributes} {...register("reason")} rows={3} />}
        </Field>
      </form>
    </Dialog>
  );
}
