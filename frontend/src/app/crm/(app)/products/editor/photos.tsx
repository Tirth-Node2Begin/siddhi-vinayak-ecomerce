"use client";

import { useState } from "react";
import { Controller, useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { FILES, UploadRow, useUploads } from "@/components/crm/uploads";
import { Badge } from "@/components/ui/badge";
import { Field, Input } from "@/components/ui/field";
import { FileDrop } from "@/components/ui/file-drop";
import { Select } from "@/components/ui/select";
import { cn } from "@/lib/cn";
import { photoUrl } from "@/lib/crm-api";
import type { ProductForm } from "@/shared/schemas/product";
import { RowButtons, Section } from "./parts";

const MAX_PHOTOS = 20;

type Props = { disabled: boolean; onRunning: (change: 1 | -1) => void };

export function Photos({ disabled, onRunning }: Props) {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<ProductForm>();
  const { fields: photos, append, move, remove } = useFieldArray({ control, name: "photos" });
  const variants = useWatch({ control, name: "variants" });
  const [dragged, setDragged] = useState<number>();
  const [over, setOver] = useState<number>();
  const [message, setMessage] = useState("");
  const uploads = useUploads("PRODUCT_IMAGE", {
    onDone: (_, result) => append({ ...result, alt: "", variant: "" }, { shouldFocus: false }),
    onRunning,
  });

  function moveTo(from: number, to: number) {
    if (from === to) return;
    move(from, to);
    setMessage(
      `Photo ${from + 1} is now photo ${to + 1} of ${photos.length}.${to === 0 ? " It is the main photo." : ""}`,
    );
  }

  const variantOptions = [
    { value: "", label: "Every variant" },
    ...variants.map((row) => ({ value: row.key, label: row.label || row.sku || "Variant without a name" })),
  ];

  return (
    <Section
      title="Photos"
      note="The first one is the main photo. Drag a photo, or use its arrows, to change the order. The descriptions are for people who can't see the photos, and for search engines."
    >
      {photos.length > 0 && (
        <ol className="flex flex-col gap-3">
          {photos.map((photo, index) => {
            const error = errors.photos?.[index];
            return (
              <li
                key={photo.uploadId}
                onDragOver={(event) => {
                  if (dragged === undefined) return;
                  event.preventDefault();
                  setOver(index);
                }}
                onDrop={(event) => {
                  if (dragged === undefined) return;
                  event.preventDefault();
                  moveTo(dragged, index);
                }}
                className={cn(
                  "flex flex-col gap-3 rounded-field bg-bg-muted p-3 transition @xl:flex-row",
                  over === index && dragged !== index && "bg-bg-selected",
                )}
              >
                <div className="flex justify-between gap-3">
                  <a
                    href={photoUrl(photo.url, 1600)}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Open photo ${index + 1} in a new tab`}
                    draggable={!disabled}
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      setDragged(index);
                    }}
                    onDragEnd={() => {
                      setDragged(undefined);
                      setOver(undefined);
                    }}
                    className="cursor-grab self-start rounded-field"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- a static export has no image optimizer */}
                    <img
                      src={photoUrl(photo.url, 320)}
                      alt=""
                      draggable={false}
                      className="size-24 rounded-field bg-bg object-contain"
                    />
                  </a>
                  <div className="flex flex-col items-end justify-between">
                    {index === 0 ? <Badge tone="info">Main photo</Badge> : <span />}
                    <RowButtons
                      name={`photo ${index + 1}`}
                      index={index}
                      count={photos.length}
                      onMove={(to) => moveTo(index, to)}
                      onRemove={() => {
                        remove(index);
                        setMessage(`Photo ${index + 1} removed.`);
                        document.getElementById("add-photo")?.focus();
                      }}
                    />
                  </div>
                </div>
                <div className="grid min-w-0 flex-1 items-start gap-3 @xl:grid-cols-2 [--color-control:var(--color-bg)]">
                  <Field label="Description of the photo" error={error?.alt?.message}>
                    {(attributes) => <Input {...attributes} {...register(`photos.${index}.alt`)} autoComplete="off" />}
                  </Field>
                  {variants.length > 0 && (
                    <Field label="Shows" error={error?.variant?.message}>
                      {(attributes) => (
                        <Controller
                          control={control}
                          name={`photos.${index}.variant`}
                          render={({ field }) => (
                            <Select
                              {...attributes}
                              ref={field.ref}
                              value={field.value}
                              onValueChange={field.onChange}
                              onBlur={field.onBlur}
                              options={variantOptions}
                              placeholder="Every variant" // Radix takes "" for nothing chosen
                              className="data-placeholder:text-text"
                            />
                          )}
                        />
                      )}
                    </Field>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {uploads.uploads.length > 0 && (
        <ul className="flex flex-col gap-3">
          {uploads.uploads.map((upload) => (
            <UploadRow
              key={upload.key}
              upload={upload}
              onRetry={() => uploads.retry(upload)}
              onRemove={() => uploads.remove(upload.key)}
            />
          ))}
        </ul>
      )}
      <FileDrop
        id="add-photo"
        label="Add photos"
        hint={FILES.PRODUCT_IMAGE.hint}
        accept={FILES.PRODUCT_IMAGE.accept}
        multiple
        disabled={disabled}
        onFiles={(files) => {
          const coming = uploads.uploads.filter((upload) => !upload.error || upload.error.retry).length;
          uploads.add(files, MAX_PHOTOS - photos.length - coming);
        }}
      />
      <p role="status" className="sr-only">
        {message}
      </p>
    </Section>
  );
}
