"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { ApiError } from "@/lib/api-client";
import { deleteRole, type Role } from "@/lib/crm-api";
import { refreshStaffAndRoles } from "@/lib/query-keys";
import { lastRoleList } from "../last-list";

/** Asks before it deletes. A role that somebody has gets an explanation instead. Mount it only while it is open. */
export function DeleteRole({ role, onClose }: { role: Role; onClose: () => void }) {
  const { id, name, staffCount } = role;
  const queryClient = useQueryClient();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ApiError>();
  // a second click can come before the button shows that it is busy
  const sent = useRef(false);

  async function remove() {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    setProblem(undefined);
    let words = "deleted";
    try {
      await deleteRole(id).catch((error: unknown) => {
        if (!(error instanceof ApiError && error.code === "NOT_FOUND")) throw error;
        words = "was already deleted";
      });
      router.replace(lastRoleList());
      toast.success(`${name} ${words}.`);
      onClose();
    } catch (error) {
      setProblem(error instanceof ApiError ? error : new ApiError(500));
      sent.current = false;
      setBusy(false);
    }
    // also after a refusal: somebody may have got the role meanwhile, or this person lost the right
    void refreshStaffAndRoles(queryClient);
  }

  if (staffCount > 0) {
    return (
      <Dialog
        open
        onOpenChange={onClose}
        title={`${name} can't be deleted yet`}
        description={`${staffCount === 1 ? "1 staff member still has" : `${staffCount.toLocaleString("en-IN")} staff members still have`} this role. Give them another one first. Deactivated staff count too.`}
        footer={
          <>
            <Button onClick={onClose}>Close</Button>
            <Link href={`/crm/staff/?roleId=${id}`} className={buttonClass({ variant: "crm-action" })}>
              Show who has it
            </Link>
          </>
        }
      />
    );
  }
  return (
    <ConfirmDialog
      open
      onOpenChange={() => !busy && onClose()}
      title={`Delete ${name}?`}
      description="Nobody has this role. This can't be undone."
      confirmLabel="Delete role"
      danger
      loading={busy}
      onConfirm={() => void remove()}
    >
      {problem && (
        <div role="alert" className="flex flex-col gap-3 rounded-field bg-bg-muted p-3 text-sm">
          <p className="flex items-start gap-2">
            <CircleAlert aria-hidden className="size-5 shrink-0 text-danger" />
            {problem.message}
          </p>
          {problem.requestId && (
            <p className="text-xs text-text-secondary">
              Reference <span className="font-mono">{problem.requestId}</span>
            </p>
          )}
        </div>
      )}
    </ConfirmDialog>
  );
}
