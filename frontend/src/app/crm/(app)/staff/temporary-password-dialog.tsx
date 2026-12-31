"use client";

import { Check, Copy } from "lucide-react";
import { useState, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";

export type TemporaryPassword = { name: string; email: string; password: string };

type Props = TemporaryPassword & {
  /** Must throw the password away */
  onClose: () => void;
  /** The button that gets the focus afterwards. The dialog this one follows is gone. */
  returnTo: RefObject<HTMLElement | null>;
};

/** Shows a temporary password this once. The parent keeps it in useState and nowhere else. */
export function TemporaryPasswordDialog({ name, email, password, onClose, returnTo }: Props) {
  const [copied, setCopied] = useState(false);

  function close() {
    onClose();
    setTimeout(() => returnTo.current?.focus()); // once the dialog no longer holds the focus
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(password); // missing without https, such as on a phone in the shop's Wi-Fi
      setCopied(true);
    } catch {
      toast.error("Couldn't copy it. Select the password and copy it yourself.");
    }
  }

  return (
    <Dialog
      open
      onOpenChange={close}
      title={`Temporary password for ${name}`}
      description="It is shown only now. When you close this, nobody can see it again."
      footer={
        <Button variant="crm-action" onClick={close}>
          Done
        </Button>
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        <div className="flex flex-wrap items-center gap-3 rounded-field bg-bg-muted p-3">
          <code aria-label="Temporary password" className="mr-auto font-mono text-lg select-all">
            {password}
          </code>
          <Button onClick={() => void copy()} className="bg-bg">
            {copied ? <Check aria-hidden className="size-4" /> : <Copy aria-hidden className="size-4" />}
            {copied ? "Copied" : "Copy password"}
          </Button>
        </div>
        <p role="status" className="sr-only">
          {copied && "Password copied."}
        </p>
        <p>
          Give it to {name} yourself. They log in with <span className="font-semibold wrap-anywhere">{email}</span> and
          choose their own password before anything else opens.
        </p>
      </div>
    </Dialog>
  );
}
