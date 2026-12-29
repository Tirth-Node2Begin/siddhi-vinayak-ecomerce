"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert } from "lucide-react";
import { useRef, useState } from "react";
import { ConfirmDialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { ApiError, isUnclear } from "@/lib/api-client";
import { deactivateStaff, reactivateStaff, resetStaffPassword, type StaffMember } from "@/lib/crm-api";
import { refreshStaffAndRoles } from "@/lib/query-keys";

export type StaffAction = "deactivate" | "reactivate" | "reset";

const WORDS = {
  deactivate: {
    label: "Deactivate",
    title: (name: string) => `Deactivate ${name}?`,
    description:
      "They are signed out on every device at once and can't log in until someone reactivates them. What they did stays in the records.",
    done: "deactivated",
  },
  reactivate: {
    label: "Reactivate",
    title: (name: string) => `Reactivate ${name}?`,
    description: "They can log in again with the password they had. Nobody is logged in by this.",
    done: "reactivated",
  },
  reset: {
    label: "Reset password",
    title: (name: string) => `Reset the password of ${name}?`,
    description:
      "They are signed out on every device at once, and the old password stops working. You get a temporary password to give to them.",
  },
};

type Props = {
  member: StaffMember;
  action: StaffAction;
  onClose: () => void;
  onPassword: (password: string) => void;
};

/** Asks before a change to somebody's access. Mount it only while it is open. */
export function StaffActionDialog({ member, action, onClose, onPassword }: Props) {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<ApiError>();
  const sent = useRef(false); // a second click can come before the button shows that it is busy
  const words = WORDS[action];
  const { id, name } = member;

  async function confirm() {
    if (sent.current) return;
    sent.current = true;
    setBusy(true);
    setProblem(undefined);
    try {
      if (action === "reset") {
        // not a mutation: its cache would keep the password
        onPassword((await resetStaffPassword(id)).temporaryPassword);
      } else {
        await (action === "deactivate" ? deactivateStaff : reactivateStaff)(id);
        toast.success(`${name} ${WORDS[action].done}.`);
      }
      onClose();
    } catch (error) {
      const known = error instanceof ApiError ? error : new ApiError(500);
      if (known.code === "INVALID_STATUS_TRANSITION") {
        toast.success(known.message); // someone else was faster, or the answer to the first try got lost
        onClose();
      } else if (action === "reset" && isUnclear(error)) {
        setProblem(
          new ApiError(known.status, {
            message: "The answer got lost, so the old password may not work any more. Reset it again to get a new one.",
            requestId: known.requestId,
          }),
        );
      } else {
        setProblem(known);
      }
    } finally {
      sent.current = false;
      setBusy(false);
      // after an error too: the rights, or the person, may have changed
      void refreshStaffAndRoles(queryClient);
    }
  }

  return (
    <ConfirmDialog
      open
      onOpenChange={() => !busy && onClose()}
      title={words.title(name)}
      description={words.description}
      confirmLabel={words.label}
      danger={action !== "reactivate"}
      loading={busy}
      onConfirm={() => void confirm()}
    >
      {problem && (
        <div role="alert" className="flex flex-col gap-2 rounded-field bg-bg-muted p-3 text-sm">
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
