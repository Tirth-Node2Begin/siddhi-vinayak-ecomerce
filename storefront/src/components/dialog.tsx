"use client";

import { X } from "lucide-react";
import { useEffect, useRef } from "react";

/** Native <dialog>: focus trap, Esc and inert background come from the browser. */
export function Dialog({
  open,
  onClose,
  title,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  className: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (open && !el?.open) el?.showModal();
    if (!open && el?.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      data-lenis-prevent
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className={`fixed overflow-hidden rounded-band border border-line bg-panel text-ink ${className}`}
    >
      <div className="flex h-full max-h-[inherit] flex-col">
        <div className="flex items-center justify-between py-4 pr-4 pl-6">
          <h2 className="text-lg font-bold tracking-tight">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-11 place-items-center rounded-control hover:bg-raised">
            <X size={20} strokeWidth={1.75} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
