"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId } from "react";
import { Controller, type FieldPath, useForm, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { SuccessButton } from "@/components/ui/success-button";
import { toast } from "@/components/ui/toaster";
import { ApiError, toastError } from "@/lib/api-client";
import { moveOrder, type OrderDetail } from "@/lib/crm-api";
import { dateHint } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { DELIVERY_METHODS, type DeliveryMethod, type OrderStatus } from "@/shared/constants";
import {
  EWAY_BILL_ABOVE_PAISE,
  orderStepSchema,
  type OrderStep,
  type OrderStepForm,
} from "@/shared/schemas/order-step";

export type StepTo = "CONFIRMED" | "PACKED" | "DISPATCHED" | "OUT_FOR_DELIVERY" | "DELIVERED";

/** The words of every step. What happens at each one: backend.md §7.6. */
export const STEPS: Record<StepTo, { action: string; title: string; description: string; done: string }> = {
  CONFIRMED: {
    action: "Confirm order",
    title: "Confirm this order?",
    description: "The price, stock and delivery are agreed. The buyer sees it on their order page.",
    done: "confirmed",
  },
  PACKED: {
    action: "Mark as packed",
    title: "Is everything packed?",
    description: "The order moves to “To dispatch”. The buyer can’t cancel it any more.",
    done: "marked as packed",
  },
  DISPATCHED: {
    action: "Mark as dispatched",
    title: "Mark as dispatched",
    description: "The order gets its invoice number. The buyer sees it on their order page.",
    done: "marked as dispatched",
  },
  OUT_FOR_DELIVERY: {
    action: "Out for delivery",
    title: "Is it out for delivery?",
    description: "The buyer sees it on their order page.",
    done: "marked as out for delivery",
  },
  DELIVERED: {
    action: "Mark as delivered",
    title: "Was it delivered?",
    description: "The buyer sees it on their order page.",
    done: "marked as delivered",
  },
};

const METHODS = (Object.keys(DELIVERY_METHODS) as DeliveryMethod[]).map((value) => ({
  value,
  label: DELIVERY_METHODS[value],
}));

type Props = { order: OrderDetail; from: OrderStatus; to: StepTo; open: boolean; onClose: () => void };

/** Asks before an order moves on and says what will happen. What was typed stays when it is closed and opened again. */
export function StepDialog({ order, from, to, open, onClose }: Props) {
  const id = useId();
  const queryClient = useQueryClient();
  const step = STEPS[to];
  const schema = orderStepSchema(to, order.totalPaise);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<OrderStepForm, unknown, OrderStep>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    shouldFocusError: false, // see onInvalid
    defaultValues: {
      note: "",
      receiverName: "",
      delivery: {
        method: "",
        carrierName: "",
        trackingNumber: "",
        vehicleNumber: "",
        ewayBillNumber: "",
        expectedDeliveryDate: "",
      },
    },
  });
  const method = useWatch({ control, name: "delivery.method" });
  const expected = useWatch({ control, name: "delivery.expectedDeliveryDate" });

  const move = useMutation({
    mutationFn: (form: OrderStep) => moveOrder(order.id, { from, to, ...form }),
    onSuccess: () => {
      toast.success(`Order ${order.orderNumber} ${step.done}.`);
      // the success button stays for its burst
      setTimeout(onClose, to === "DELIVERED" ? 900 : 0);
    },
    onError: (error) => {
      const fields = Object.entries(error instanceof ApiError ? (error.fields ?? {}) : {});
      for (const [name, message] of fields) setError(name as FieldPath<OrderStepForm>, { message });
      if (fields.length) return onInvalid();
      toastError(error);
      // someone else was faster: the page shows the latest. After any other answer it can be sent again.
      if (error instanceof ApiError && error.code === "INVALID_STATUS_TRANSITION") onClose();
    },
    // after an error too: someone else may have moved it
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: qk.crm.order(order.id) }),
        queryClient.invalidateQueries({ queryKey: qk.crm.orders() }),
        queryClient.invalidateQueries({ queryKey: qk.crm.dashboard() }),
      ]),
  });

  // the fields change with the method, and React Hook Form would go through them in the order they first appeared
  const onInvalid = () =>
    setTimeout(() => document.getElementById(id)?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus());

  const save = { type: "submit", form: id, loading: move.isPending } as const;
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => !next && !move.isPending && onClose()}
      title={step.title}
      description={
        to === "DELIVERED" && order.paymentStatus === "UNPAID"
          ? `${step.description} The payment stays unpaid until it is recorded.`
          : step.description
      }
      footer={
        <>
          <Button onClick={onClose} disabled={move.isPending}>
            Go back
          </Button>
          {to === "DELIVERED" ? (
            <SuccessButton {...save} done={move.isSuccess} doneLabel="Delivered">
              {step.action}
            </SuccessButton>
          ) : (
            <Button {...save} variant="crm-action">
              {step.action}
            </Button>
          )}
        </>
      }
    >
      <form
        id={id}
        noValidate
        onSubmit={handleSubmit((form) => move.mutate(form), onInvalid)}
        className="flex flex-col gap-5"
      >
        {to === "DISPATCHED" && (
          <>
            <Field label="How is it sent?" error={errors.delivery?.method?.message}>
              {(attributes) => (
                <Controller
                  control={control}
                  name="delivery.method"
                  render={({ field }) => (
                    <Select
                      {...attributes}
                      ref={field.ref}
                      value={field.value}
                      onValueChange={field.onChange}
                      onBlur={field.onBlur}
                      options={METHODS}
                      placeholder="Choose"
                    />
                  )}
                />
              )}
            </Field>
            {(method === "COURIER" || method === "TRANSPORT") && (
              <>
                <Field
                  label={method === "COURIER" ? "Courier" : "Transporter"}
                  error={errors.delivery?.carrierName?.message}
                >
                  {(attributes) => <Input {...attributes} {...register("delivery.carrierName")} />}
                </Field>
                <Field
                  label={method === "COURIER" ? "Tracking number" : "LR or docket number"}
                  error={errors.delivery?.trackingNumber?.message}
                >
                  {(attributes) => (
                    <Input {...attributes} {...register("delivery.trackingNumber")} className="font-mono" />
                  )}
                </Field>
              </>
            )}
            {method === "OWN_VEHICLE" && (
              <Field label="Vehicle number" error={errors.delivery?.vehicleNumber?.message}>
                {(attributes) => (
                  <Input
                    {...attributes}
                    {...register("delivery.vehicleNumber")}
                    autoCapitalize="characters"
                    className="font-mono uppercase"
                  />
                )}
              </Field>
            )}
            <Field
              label="Expected delivery date"
              hint={dateHint(expected)}
              error={errors.delivery?.expectedDeliveryDate?.message}
            >
              {(attributes) => (
                // without max the year takes six digits
                <Input {...attributes} {...register("delivery.expectedDeliveryDate")} type="date" max="9999-12-31" />
              )}
            </Field>
            {order.totalPaise > EWAY_BILL_ABOVE_PAISE && (
              <Field
                label="E-way bill number"
                hint="Needed because this order is over ₹50,000"
                error={errors.delivery?.ewayBillNumber?.message}
              >
                {(attributes) => (
                  <Input
                    {...attributes}
                    {...register("delivery.ewayBillNumber")}
                    inputMode="numeric"
                    className="font-mono"
                  />
                )}
              </Field>
            )}
          </>
        )}
        {to === "DELIVERED" && (
          <Field label="Received by (optional)" error={errors.receiverName?.message}>
            {(attributes) => <Input {...attributes} {...register("receiverName")} />}
          </Field>
        )}
        <Field label="Note (optional)" hint="The buyer sees it too" error={errors.note?.message}>
          {(attributes) => <Input {...attributes} {...register("note")} />}
        </Field>
      </form>
    </Dialog>
  );
}
