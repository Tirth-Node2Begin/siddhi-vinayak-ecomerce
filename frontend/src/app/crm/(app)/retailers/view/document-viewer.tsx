"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Download, ExternalLink, ZoomIn, ZoomOut } from "lucide-react";
import { Tabs } from "radix-ui";
import { useEffect, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, LoadError } from "@/components/ui/empty-state";
import { Tooltip } from "@/components/ui/tooltip";
import { fileUrl, type RetailerDetail, type RetailerDocument } from "@/lib/crm-api";
import { formatDateInSentence } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { RETAILER_DOCUMENTS, type RetailerDocumentKind } from "@/shared/constants";

const KINDS = Object.keys(RETAILER_DOCUMENTS) as RetailerDocumentKind[];
const ZOOMS = [100, 150, 200, 300, 400];

// from 1024 px it takes the height that is left (RetailerView)
const STAGE = "h-[65dvh] min-h-80 rounded-field bg-bg-muted lg:h-auto lg:min-h-0 lg:flex-1";

type State = "loading" | "ready" | "failed";
type FileProps = { file: RetailerDocument; onRetry: () => void };

const Loading = () => (
  <p role="status" className="p-5 text-sm text-text-secondary">
    Loading the document…
  </p>
);

const Failed = ({ onRetry }: Pick<FileProps, "onRetry">) => (
  <div className={STAGE}>
    <LoadError title="Couldn't load this document." onRetry={onRetry} />
  </div>
);

function Picture({ file, onRetry }: FileProps) {
  const [state, setState] = useState<State>("loading");
  const [zoom, setZoom] = useState(0);
  if (state === "failed") return <Failed onRetry={onRetry} />;
  const label = RETAILER_DOCUMENTS[file.kind];
  return (
    <>
      <div className="flex items-center gap-2">
        <Tooltip label="Zoom out">
          <Button
            size="icon"
            aria-label="Zoom out"
            aria-disabled={state !== "ready" || zoom === 0}
            onClick={() => setZoom(zoom - 1)}
          >
            <ZoomOut aria-hidden className="size-5" />
          </Button>
        </Tooltip>
        <span aria-live="polite" className="w-12 text-center text-sm tabular-nums">
          {ZOOMS[zoom]}%
        </span>
        <Tooltip label="Zoom in">
          <Button
            size="icon"
            aria-label="Zoom in"
            aria-disabled={state !== "ready" || zoom === ZOOMS.length - 1}
            onClick={() => setZoom(zoom + 1)}
          >
            <ZoomIn aria-hidden className="size-5" />
          </Button>
        </Tooltip>
      </div>
      {/* gets the focus, so the arrow keys move an enlarged picture */}
      <div role="group" aria-label={`${label}, scrollable`} tabIndex={0} className={`${STAGE} overflow-auto`}>
        {state === "loading" && <Loading />}
        {/* eslint-disable-next-line @next/next/no-img-element -- private file, and a static export has no image optimizer */}
        <img
          src={fileUrl(file.uploadId)}
          alt={label}
          onLoad={() => setState("ready")}
          onError={() => setState("failed")}
          style={{ width: `${ZOOMS[zoom]}%` }}
          className={state === "ready" ? "max-w-none" : "invisible h-0"}
        />
      </div>
    </>
  );
}

/** A frame can't say that its file failed to load, so the server is asked first. */
function Pdf({ file, onRetry }: FileProps) {
  const [state, setState] = useState<State>("loading");
  const src = fileUrl(file.uploadId);
  useEffect(() => {
    const question = new AbortController();
    fetch(src, { method: "HEAD", cache: "no-store", credentials: "same-origin", signal: question.signal }).then(
      (answer) => setState(answer.ok ? "ready" : "failed"),
      () => {
        if (!question.signal.aborted) setState("failed");
      },
    );
    return () => question.abort();
  }, [src]);

  if (state === "failed") return <Failed onRetry={onRetry} />;
  if (state === "loading") {
    return (
      <div className={STAGE}>
        <Loading />
      </div>
    );
  }
  return (
    <>
      <p className="text-sm text-text-muted lg:hidden">If it doesn&apos;t show here, open it in a new tab.</p>
      <iframe src={src} title={RETAILER_DOCUMENTS[file.kind]} className={`${STAGE} w-full`} />
    </>
  );
}

function Preview({ file, profileId }: { file: RetailerDocument; profileId: string }) {
  const queryClient = useQueryClient();
  const [attempt, setAttempt] = useState(0);
  const View = file.mimeType === "application/pdf" ? Pdf : Picture;
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="min-w-0 text-sm wrap-anywhere">
          {file.name}
          <span className="block text-text-secondary">Uploaded {formatDateInSentence(file.uploadedAt)}</span>
        </p>
        <div className="flex flex-wrap gap-2">
          <a href={fileUrl(file.uploadId)} target="_blank" rel="noopener" className={buttonClass({ size: "sm" })}>
            <ExternalLink aria-hidden className="size-4" />
            Open in a new tab
          </a>
          <a href={fileUrl(file.uploadId, true)} download className={buttonClass({ size: "sm" })}>
            <Download aria-hidden className="size-4" />
            Download
          </a>
        </div>
      </div>
      <View
        key={attempt}
        file={file}
        onRetry={() => {
          setAttempt(attempt + 1);
          // the retailer may have sent another file in the meantime
          void queryClient.invalidateQueries({ queryKey: qk.crm.retailer(profileId) });
        }}
      />
    </>
  );
}

export function DocumentViewer({ retailer }: { retailer: RetailerDetail }) {
  return (
    <Card className="lg:min-h-0 lg:flex-1">
      <Tabs.Root defaultValue={KINDS[0]} className="flex h-full flex-col gap-4">
        <Tabs.List aria-label="Documents" className="flex flex-wrap gap-1 rounded-control bg-control p-1">
          {KINDS.map((kind) => (
            <Tabs.Trigger
              key={kind}
              value={kind}
              className="flex min-h-9 grow cursor-pointer items-center justify-center gap-1.5 rounded-badge px-3 text-sm font-semibold text-text-secondary transition hover:bg-control-hover data-[state=active]:bg-crm-action data-[state=active]:text-bg pointer-coarse:min-h-11"
            >
              {RETAILER_DOCUMENTS[kind]}
              {retailer.missingDocuments.includes(kind) && (
                <>
                  <CircleAlert aria-hidden className="size-4" />
                  <span className="sr-only">, missing</span>
                </>
              )}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {KINDS.map((kind) => {
          const file = retailer.documents.find((document) => document.kind === kind);
          return (
            <Tabs.Content
              key={kind}
              value={kind}
              className="flex min-h-0 flex-1 flex-col gap-3 data-[state=inactive]:hidden"
            >
              {file ? (
                // a replaced document has a new ID and starts afresh
                <Preview key={file.uploadId} file={file} profileId={retailer.id} />
              ) : retailer.missingDocuments.includes(kind) ? (
                <EmptyState
                  title="This document is missing."
                  description="It is needed before the retailer can be approved."
                />
              ) : (
                <EmptyState title="This document wasn't sent." description="It is optional." />
              )}
            </Tabs.Content>
          );
        })}
      </Tabs.Root>
    </Card>
  );
}
