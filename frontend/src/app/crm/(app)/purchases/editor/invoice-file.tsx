import { Download } from "lucide-react";
import { useEffect } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { FILES, UploadRow, useUploads } from "@/components/crm/uploads";
import { Button, buttonClass } from "@/components/ui/button";
import { FileDrop } from "@/components/ui/file-drop";
import { fileUrl } from "@/lib/crm-api";
import type { PurchaseForm } from "@/shared/schemas/purchase";
import { FileLink } from "../../products/editor/parts";

/** Opens in a new tab or is saved; both through the staff address, which checks who asks. */
export const InvoiceLinks = ({ uploadId, name }: { uploadId: string; name: string }) => (
  <div className="flex flex-wrap items-center gap-2">
    <FileLink url={fileUrl(uploadId)} name={name} />
    <a href={fileUrl(uploadId, true)} download className={buttonClass()}>
      <Download aria-hidden className="size-4" />
      Download
    </a>
  </div>
);

export type Waiting = "running" | "failed" | null;

type Props = {
  /** While saving: a file that is chosen now would be lost */
  disabled: boolean;
  /** A chosen file is on its way or failed: saving now would leave it out */
  onWaiting: (waiting: Waiting) => void;
};

export function InvoiceFile({ disabled, onWaiting }: Props) {
  const { control, setValue, getFieldState, formState } = useFormContext<PurchaseForm>();
  const invoice = useWatch({ control, name: "invoice" });
  const { error } = getFieldState("invoice", formState);
  const change = (value: PurchaseForm["invoice"]) =>
    setValue("invoice", value, { shouldDirty: true, shouldValidate: true });
  const { uploads, add, retry, remove } = useUploads("PURCHASE_INVOICE", {
    onDone: (file, { uploadId }) => change({ uploadId, name: file.name }),
    onRunning: () => {}, // `waiting` below knows more
  });
  const waiting = uploads.some((upload) => upload.error) ? "failed" : uploads.length > 0 ? "running" : null;
  useEffect(() => onWaiting(waiting), [waiting, onWaiting]);
  const focusButton = () => document.getElementById("invoice-file")?.focus(); // the button that was pressed goes away
  return (
    <div role="group" aria-label="Invoice file" className="flex flex-col gap-2">
      {invoice && (
        <>
          <InvoiceLinks {...invoice} />
          <Button
            variant="ghost"
            className="self-start"
            onClick={() => {
              change(null);
              focusButton();
            }}
          >
            Remove file
          </Button>
        </>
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
                focusButton();
              }}
            />
          ))}
        </ul>
      )}
      <FileDrop
        id="invoice-file"
        label={invoice ? "Replace file" : "Add file"}
        hint={FILES.PURCHASE_INVOICE.hint}
        accept={FILES.PURCHASE_INVOICE.accept}
        disabled={disabled}
        onFiles={(files) => {
          uploads.forEach(({ key }) => remove(key)); // only the last one chosen counts
          add(files, 1);
        }}
      />
      {error?.message && (
        <p role="alert" className="text-sm text-danger">
          {error.message}
        </p>
      )}
    </div>
  );
}
