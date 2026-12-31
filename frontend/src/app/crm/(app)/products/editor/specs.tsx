"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import type { ProductForm } from "@/shared/schemas/product";
import { RowButtons, Section } from "./parts";

export function Specs() {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<ProductForm>();
  const { fields: specs, append, move, remove } = useFieldArray({ control, name: "specs" });
  const [message, setMessage] = useState("");
  return (
    <Section
      title="Specifications"
      note="What is the same for every variant, such as IP rating or beam angle. What tells two SKUs apart belongs under Variants."
    >
      {specs.length > 0 && (
        <ol className="flex flex-col gap-3">
          {specs.map((spec, index) => (
            <li
              key={spec.id}
              className="flex flex-col gap-3 rounded-field bg-bg-muted p-3 [--color-control:var(--color-bg)] @xl:flex-row"
            >
              <div role="group" aria-label={`Specification ${index + 1}`} className="grid flex-1 gap-3 @md:grid-cols-2">
                <Field label="Name" error={errors.specs?.[index]?.name?.message}>
                  {(attributes) => <Input {...attributes} {...register(`specs.${index}.name`)} autoComplete="off" />}
                </Field>
                <Field label="Value" error={errors.specs?.[index]?.value?.message}>
                  {(attributes) => <Input {...attributes} {...register(`specs.${index}.value`)} autoComplete="off" />}
                </Field>
              </div>
              <div className="self-end">
                <RowButtons
                  name={`specification ${index + 1}`}
                  index={index}
                  count={specs.length}
                  onMove={(to) => {
                    move(index, to);
                    setMessage(`Specification ${index + 1} is now number ${to + 1} of ${specs.length}.`);
                  }}
                  onRemove={() => {
                    remove(index);
                    setMessage(`Specification ${index + 1} removed.`);
                    document.getElementById("add-spec")?.focus();
                  }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
      <Button
        id="add-spec"
        className="self-start"
        disabled={specs.length >= 50}
        onClick={() => append({ name: "", value: "" })}
      >
        <Plus aria-hidden className="size-4" />
        Add specification
      </Button>
      <p role="status" className="sr-only">
        {message}
      </p>
    </Section>
  );
}
