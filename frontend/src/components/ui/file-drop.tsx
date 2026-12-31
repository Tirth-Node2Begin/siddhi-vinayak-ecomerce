"use client";

import { Upload } from "lucide-react";
import { useRef, useState, type ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { Button } from "./button";

type Props = Pick<ComponentProps<"button">, "id"> & {
  /** "Add photos" */
  label: string;
  /** Which files may be chosen: "JPG, PNG or WebP, up to 10 MB each" */
  hint: string;
  accept: string;
  multiple?: boolean;
  disabled?: boolean;
  onFiles: (files: File[]) => void;
};

/** A button that opens the file window; with a mouse, files can be dropped on it as well. */
export function FileDrop({ id, label, hint, accept, multiple, disabled, onFiles }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(event) => {
        // not for something else on the page that is being dragged
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setOver(!disabled);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setOver(false);
        const files = [...event.dataTransfer.files];
        if (!disabled && files.length > 0) onFiles(multiple ? files : files.slice(0, 1));
      }}
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-2 rounded-field border border-dashed border-border-input p-3 transition",
        over && "bg-bg-selected",
      )}
    >
      <Button id={id} disabled={disabled} onClick={() => input.current?.click()}>
        <Upload aria-hidden className="size-4" />
        {label}
      </Button>
      <p className="text-sm text-text-muted">{hint}</p>
      <input
        ref={input}
        type="file"
        aria-label={label}
        tabIndex={-1}
        hidden
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        onChange={(event) => {
          const files = [...(event.target.files ?? [])];
          event.target.value = ""; // so the same file can be chosen again
          if (files.length > 0) onFiles(files);
        }}
      />
    </div>
  );
}
