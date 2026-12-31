"use client";

import { CircleAlert } from "lucide-react";
import { useEffect, useId } from "react";
import { Button } from "@/components/ui/button";
import { FileDrop } from "@/components/ui/file-drop";
import type { Picture } from "@/lib/crm-api";
import { FILES, UploadRow, useUploads } from "./uploads";

type Props = {
  /** "Photo", "Logo" */
  label: string;
  purpose: "CATEGORY_IMAGE" | "BRAND_LOGO" | "COMPANY_LOGO";
  value: Picture | null;
  onChange: (value: Picture | null) => void;
  /** Whether a chosen file is on its way or failed: saving now would leave it out (FormDialog) */
  onWaiting: (waiting: boolean) => void;
  /** While saving: a file that is dropped now would be lost */
  disabled: boolean;
  error?: string;
};

/** One picture of a record: upload with progress, cancel and retry, then preview, replace and remove. */
export function ImageField({ label, purpose, value, onChange, onWaiting, disabled, error }: Props) {
  const id = useId();
  const noun = label.toLowerCase();
  const { uploads, add, retry, remove } = useUploads(purpose, {
    onDone: (_, result) => onChange(result),
    onRunning: () => {}, // `waiting` below knows more
  });
  const waiting = uploads.length > 0;
  useEffect(() => onWaiting(waiting), [waiting, onWaiting]);
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <p className="text-sm font-semibold">{label}</p>
      {value && (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- a static export has no image optimizer */}
          <img
            src={value.url}
            alt={`The ${noun} now`}
            className="size-20 shrink-0 rounded-field bg-bg-muted object-contain"
          />
          <Button
            variant="ghost"
            disabled={disabled}
            onClick={() => {
              onChange(null);
              document.getElementById(id)?.focus(); // this button goes away
            }}
          >
            Remove {noun}
          </Button>
        </div>
      )}
      {uploads.length > 0 && (
        <ul>
          {uploads.map((upload) => (
            <UploadRow
              key={upload.key}
              upload={upload}
              onRetry={() => retry(upload)}
              onRemove={() => {
                remove(upload.key);
                document.getElementById(id)?.focus();
              }}
            />
          ))}
        </ul>
      )}
      <FileDrop
        id={id}
        label={value ? `Replace ${noun}` : `Add ${noun}`}
        hint={FILES[purpose].hint}
        accept={FILES[purpose].accept}
        disabled={disabled}
        onFiles={(files) => {
          uploads.forEach(({ key }) => remove(key)); // only the last one chosen counts
          add(files, 1);
        }}
      />
      {error && (
        <p role="alert" className="flex items-center gap-1.5 text-sm text-danger">
          <CircleAlert aria-hidden className="size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
