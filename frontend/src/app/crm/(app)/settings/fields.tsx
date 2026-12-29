"use client";

import { Plus } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { Controller, useFieldArray, useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { RowButtons } from "../products/editor/parts";

type Common = { name: string; label: string; hint?: string };

/** The message of a field; for a list, the one about the list as a whole */
function useProblem(name: string) {
  const { getFieldState, formState } = useFormContext();
  const error = getFieldState(name, formState).error as { message?: string; root?: { message?: string } } | undefined;
  return error?.message ?? error?.root?.message;
}

type TextProps = Common & Omit<ComponentProps<typeof Input>, "name"> & { /** "₹", "+91" */ before?: string };

export function TextField({ name, label, hint, before, className, ...props }: TextProps) {
  const { register } = useFormContext();
  return (
    <Field label={label} hint={hint} error={useProblem(name)}>
      {(attributes) => (
        <div className="relative">
          {before && (
            <span aria-hidden className="absolute top-0 left-3 leading-11 text-text-secondary">
              {before}
            </span>
          )}
          <Input
            autoComplete="off"
            {...props}
            {...attributes}
            {...register(name)}
            className={[before && (before.length > 1 ? "pl-12" : "pl-8"), className].filter(Boolean).join(" ")}
          />
        </div>
      )}
    </Field>
  );
}

export function TextAreaField({ name, label, hint, rows }: Common & { rows?: number }) {
  const { register } = useFormContext();
  return (
    <Field label={label} hint={hint} error={useProblem(name)}>
      {(attributes) => <Textarea rows={rows} {...attributes} {...register(name)} />}
    </Field>
  );
}

export function ChoiceField({ name, label, hint, options }: Common & Pick<ComponentProps<typeof Select>, "options">) {
  const { control } = useFormContext();
  return (
    <Field label={label} hint={hint} error={useProblem(name)}>
      {(attributes) => (
        <Controller
          control={control}
          name={name}
          render={({ field }) => (
            <Select
              {...attributes}
              ref={field.ref}
              value={field.value}
              onValueChange={field.onChange}
              onBlur={field.onBlur}
              options={options}
              placeholder="Choose one"
            />
          )}
        />
      )}
    </Field>
  );
}

export function SwitchField({ name, label, hint }: Common) {
  const { control, formState } = useFormContext();
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Switch
          checked={field.value}
          onCheckedChange={field.onChange}
          description={hint}
          disabled={formState.isSubmitting}
        >
          {label}
        </Switch>
      )}
    />
  );
}

/** Reasons to choose from, in the order in which people see them. */
export function ReasonsField({ name, label, hint }: Common) {
  const { control, register, getFieldState, formState } = useFormContext();
  const { fields, append, move, remove } = useFieldArray({ control, name });
  const [message, setMessage] = useState("");
  const problem = useProblem(name);
  const addId = `add-${name}`;
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-3">
      <div>
        <p className="text-sm font-semibold">{label}</p>
        {hint && <p className="text-sm text-text-muted">{hint}</p>}
      </div>
      <ol className="flex flex-col gap-2">
        {fields.map((row, index) => (
          <li
            key={row.id}
            className="flex flex-wrap items-end justify-end gap-2 rounded-field bg-bg-muted p-3 [--color-control:var(--color-bg)]"
          >
            <div className="min-w-0 flex-1 basis-60">
              <Field
                label={`Reason ${index + 1}`}
                error={getFieldState(`${name}.${index}.text`, formState).error?.message}
              >
                {(attributes) => (
                  <Input {...attributes} {...register(`${name}.${index}.text`)} maxLength={300} autoComplete="off" />
                )}
              </Field>
            </div>
            <RowButtons
              name={`reason ${index + 1}`}
              index={index}
              count={fields.length}
              onMove={(to) => {
                move(index, to);
                setMessage(`Reason ${index + 1} is now number ${to + 1} of ${fields.length}.`);
              }}
              onRemove={() => {
                remove(index);
                setMessage(`Reason ${index + 1} removed.`);
                document.getElementById(addId)?.focus();
              }}
            />
          </li>
        ))}
      </ol>
      {problem && (
        <p role="alert" className="text-sm text-danger">
          {problem}
        </p>
      )}
      <Button id={addId} className="self-start" disabled={fields.length >= 30} onClick={() => append({ text: "" })}>
        <Plus aria-hidden className="size-4" />
        Add reason
      </Button>
      <p role="status" className="sr-only">
        {message}
      </p>
    </div>
  );
}
