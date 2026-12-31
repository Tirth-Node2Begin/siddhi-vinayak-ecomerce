"use client";

import { FileText, RotateCw, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, ON_ROW } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { ApiError } from "@/lib/api-client";
import { uploadFile } from "@/lib/crm-api";

const PICTURE = {
  accept: "image/jpeg,image/png,image/webp",
  hint: "JPG, PNG or WebP, up to 5 MB",
  wrong: "This is not a JPG, PNG or WebP picture.",
  maxMb: 5,
};

/** The limits of UploadService.php */
export const FILES = {
  PRODUCT_IMAGE: {
    ...PICTURE,
    hint: "JPG, PNG or WebP, up to 10 MB each",
    wrong: "This is not a JPG, PNG or WebP photo.",
    maxMb: 10,
  },
  PRODUCT_DATASHEET: { accept: "application/pdf", hint: "PDF, up to 10 MB", wrong: "This is not a PDF.", maxMb: 10 },
  PURCHASE_INVOICE: {
    accept: "application/pdf,image/jpeg,image/png",
    hint: "PDF, JPG or PNG, up to 10 MB",
    wrong: "This is not a PDF, JPG or PNG file.",
    maxMb: 10,
  },
  CATEGORY_IMAGE: PICTURE,
  BRAND_LOGO: PICTURE,
  COMPANY_LOGO: {
    accept: "image/png,image/jpeg",
    hint: "PNG or JPG, up to 2 MB",
    wrong: "This is not a PNG or JPG picture.",
    maxMb: 2,
  },
};

export type Purpose = keyof typeof FILES;

/** Checked before anything is sent; the server looks into the file itself. */
function problemOf(file: File, purpose: Purpose) {
  const { accept, wrong, maxMb } = FILES[purpose];
  if (!accept.split(",").includes(file.type)) return wrong;
  if (file.size > maxMb * 1024 * 1024) return `This file is larger than ${maxMb} MB. Choose a smaller one.`;
  return null;
}

export type Upload = {
  key: number;
  file: File;
  /** An address in this browser, for a photo that is still being sent */
  preview: string | null;
  /** 0 to 1 */
  progress: number;
  error?: { message: string; reference?: string; retry: boolean };
};

type Options = {
  onDone: (file: File, result: { uploadId: string; url: string }) => void;
  /** +1 when a file starts waiting or uploading, -1 when that is over */
  onRunning: (change: 1 | -1) => void;
};

/** Files on their way to the server, one after the other so they arrive in the order they were chosen. */
export function useUploads(purpose: Purpose, { onDone, onRunning }: Options) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const jobs = useRef(new Map<number, { stop: AbortController; preview: string | null }>());
  const queue = useRef(Promise.resolve());
  const next = useRef(0);

  useEffect(() => {
    const running = jobs.current;
    return () => running.forEach((_, key) => forget(running, key));
  }, []);

  const change = (key: number, part: Partial<Upload>) =>
    setUploads((all) => all.map((upload) => (upload.key === key ? { ...upload, ...part } : upload)));

  function start(key: number, file: File) {
    const stop = new AbortController();
    jobs.current.set(key, { stop, preview: jobs.current.get(key)?.preview ?? null });
    onRunning(1);
    queue.current = queue.current.then(async () => {
      try {
        if (stop.signal.aborted) return;
        const result = await uploadFile(file, purpose, (progress) => change(key, { progress }), stop.signal);
        if (stop.signal.aborted) return;
        remove(key);
        onDone(file, result);
      } catch (error) {
        if (stop.signal.aborted) return;
        const known = error instanceof ApiError ? error : null;
        change(key, {
          error: {
            message: known?.fields?.file ?? known?.message ?? "The upload failed. Please try again.",
            reference: known?.requestId,
            retry: true,
          },
        });
      } finally {
        onRunning(-1);
      }
    });
  }

  /** `room`: how many more there can be */
  function add(files: File[], room: number) {
    const added = files.map((file, index): Upload => {
      const message = index < room ? problemOf(file, purpose) : "A product can have 20 photos.";
      const preview = file.type.startsWith("image/") && !message ? URL.createObjectURL(file) : null;
      return {
        key: next.current++,
        file,
        preview,
        progress: 0,
        error: message ? { message, retry: false } : undefined,
      };
    });
    setUploads((all) => [...all, ...added]);
    for (const { key, file, preview, error } of added) {
      if (error) continue;
      jobs.current.set(key, { stop: new AbortController(), preview });
      start(key, file);
    }
  }

  function retry(upload: Upload) {
    change(upload.key, { error: undefined, progress: 0 });
    start(upload.key, upload.file);
  }

  function remove(key: number) {
    forget(jobs.current, key);
    setUploads((all) => all.filter((upload) => upload.key !== key));
  }

  return { uploads, add, retry, remove };
}

function forget(jobs: Map<number, { stop: AbortController; preview: string | null }>, key: number) {
  const job = jobs.get(key);
  job?.stop.abort();
  if (job?.preview) URL.revokeObjectURL(job.preview);
  jobs.delete(key);
}

type RowProps = { upload: Upload; onRetry: () => void; onRemove: () => void };

export function UploadRow({ upload: { file, preview, progress, error }, onRetry, onRemove }: RowProps) {
  const percent = Math.round(progress * 100);
  return (
    <li className="flex flex-wrap items-start gap-3 rounded-field bg-bg-muted p-3">
      {preview ? (
        // eslint-disable-next-line @next/next/no-img-element -- a file that is only in this browser yet
        <img src={preview} alt="" className="size-14 shrink-0 rounded-field object-cover" />
      ) : (
        <FileText aria-hidden className="m-1 size-5 shrink-0" />
      )}
      <div className="min-w-0 flex-1 basis-40">
        <p className="truncate text-sm font-semibold">{file.name}</p>
        {error ? (
          <p role="alert" className="text-sm text-danger">
            {error.message}
            {error.reference && (
              <span className="block text-xs text-text-secondary">
                Reference <span className="font-mono">{error.reference}</span>
              </span>
            )}
          </p>
        ) : (
          <>
            <p className="text-sm text-text-secondary">
              {percent === 0 ? "Waiting…" : percent < 100 ? `${percent}% uploaded` : "Checking the file…"}
            </p>
            <div
              role="progressbar"
              aria-label={`Uploading ${file.name}`}
              aria-valuenow={percent}
              aria-valuemin={0}
              aria-valuemax={100}
              className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-bg-selected"
            >
              <div className="h-full rounded-full bg-crm-action transition-all" style={{ width: `${percent}%` }} />
            </div>
          </>
        )}
      </div>
      <div className="ml-auto flex">
        {error?.retry && (
          <Tooltip label="Try again">
            <Button
              variant="ghost"
              size="icon"
              className={ON_ROW}
              aria-label={`Upload ${file.name} again`}
              onClick={onRetry}
            >
              <RotateCw aria-hidden className="size-5" />
            </Button>
          </Tooltip>
        )}
        <Tooltip label="Remove">
          <Button variant="ghost" size="icon" className={ON_ROW} aria-label={`Remove ${file.name}`} onClick={onRemove}>
            <X aria-hidden className="size-5" />
          </Button>
        </Tooltip>
      </div>
    </li>
  );
}
