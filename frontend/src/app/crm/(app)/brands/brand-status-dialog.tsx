"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { ApiError } from "@/lib/api-client";
import { updateBrand, type Brand } from "@/lib/crm-api";
import { qk, refreshCatalogue } from "@/lib/query-keys";
import { latestBrand } from "./latest-brand";

/** "Its 5 products (2 of them archived) keep the brand." */
function whoKeepsIt({ productCount, archivedCount }: Brand) {
  const total = productCount + archivedCount;
  if (total === 0) return "No products use it.";
  const archived =
    archivedCount === 0
      ? ""
      : archivedCount < total
        ? ` (${archivedCount.toLocaleString("en-IN")} of them archived)`
        : " (archived)";
  return `Its ${total.toLocaleString("en-IN")} ${total === 1 ? "product" : "products"}${archived} ${total === 1 ? "keeps" : "keep"} the brand, and past orders don't change.`;
}

type Props = { brand: Brand; onClose: () => void };

/** Deactivates an active brand and reactivates an inactive one. Mount it only while it is open. */
export function BrandStatusDialog({ brand: opened, onClose }: Props) {
  const queryClient = useQueryClient();
  const [brand, setBrand] = useState(opened);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ApiError>();
  const { id, name, updatedAt } = brand;
  const activate = !opened.isActive;

  async function run(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setProblem(undefined);
    try {
      await action();
    } catch (error) {
      const known = error instanceof ApiError ? error : new ApiError(500);
      if (known.code === "FORBIDDEN") void queryClient.invalidateQueries({ queryKey: qk.crm.me() });
      setProblem(known);
    } finally {
      setBusy(false);
    }
  }

  const confirm = () =>
    run(async () => {
      await updateBrand(id, { updatedAt, isActive: activate });
      await refreshCatalogue(queryClient);
      toast.success(`${name} ${activate ? "reactivated" : "deactivated"}.`);
      onClose();
    });

  const reload = () =>
    run(async () => {
      const latest = await latestBrand(queryClient, id);
      if (latest?.isActive === opened.isActive) return setBrand(latest);
      if (latest) toast.success(`${latest.name} is already ${activate ? "active" : "inactive"}.`);
      onClose();
    });

  const gone = problem?.code === "NOT_FOUND";
  return (
    <ConfirmDialog
      open
      onOpenChange={() => !busy && onClose()}
      title={`${activate ? "Reactivate" : "Deactivate"} ${name}?`}
      description={
        activate
          ? "It can be chosen for new products again, and its own page on the website comes back."
          : `${whoKeepsIt(brand)} It can't be chosen for new products, and its own page on the website is gone until you reactivate it.`
      }
      confirmLabel={activate ? "Reactivate" : "Deactivate"}
      danger={!activate}
      loading={busy}
      onConfirm={() => void confirm()}
    >
      {problem && (
        <div role="alert" className="flex flex-col items-start gap-3 rounded-field bg-bg-muted p-3 text-sm">
          <p className="flex items-start gap-2">
            <CircleAlert aria-hidden className="size-5 shrink-0 text-danger" />
            {gone ? "This brand doesn't exist any more." : problem.message}
          </p>
          {problem.requestId && (
            <p className="text-xs text-text-secondary">
              Reference <span className="font-mono">{problem.requestId}</span>
            </p>
          )}
          {(gone || problem.code === "VERSION_CONFLICT") && (
            <Button onClick={() => void reload()}>Load the latest version</Button>
          )}
        </div>
      )}
    </ConfirmDialog>
  );
}
