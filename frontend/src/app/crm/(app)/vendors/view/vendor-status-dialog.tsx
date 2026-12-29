"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { ApiError } from "@/lib/api-client";
import { getVendor, updateVendor, type VendorDetail } from "@/lib/crm-api";
import { qk, refreshVendors } from "@/lib/query-keys";

type Props = { vendor: VendorDetail; onClose: () => void };

/** Deactivates an active vendor and reactivates an inactive one. Mount it only while it is open. */
export function VendorStatusDialog({ vendor: opened, onClose }: Props) {
  const queryClient = useQueryClient();
  const [vendor, setVendor] = useState(opened);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ApiError>();
  const { id, name, updatedAt } = vendor;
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
      await updateVendor(id, { updatedAt, isActive: activate });
      await refreshVendors(queryClient);
      toast.success(`${name} ${activate ? "reactivated" : "deactivated"}.`);
      onClose();
    });

  const reload = () =>
    run(async () => {
      const latest = await queryClient.fetchQuery({
        queryKey: qk.crm.vendor(id),
        queryFn: () => getVendor(id),
        staleTime: 0,
      });
      if (latest?.isActive === opened.isActive) return setVendor(latest);
      if (latest) toast.success(`${latest.name} is already ${activate ? "active" : "inactive"}.`);
      onClose();
    });

  return (
    <ConfirmDialog
      open
      onOpenChange={() => !busy && onClose()}
      title={`${activate ? "Reactivate" : "Deactivate"} ${name}?`}
      description={
        activate
          ? "It can be chosen for new purchases again."
          : "It can't be chosen for new purchases until you reactivate it. Its purchases stay as they are."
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
            {problem.message}
          </p>
          {problem.requestId && (
            <p className="text-xs text-text-secondary">
              Reference <span className="font-mono">{problem.requestId}</span>
            </p>
          )}
          {(problem.code === "NOT_FOUND" || problem.code === "VERSION_CONFLICT") && (
            <Button onClick={() => void reload()}>Load the latest version</Button>
          )}
        </div>
      )}
    </ConfirmDialog>
  );
}
