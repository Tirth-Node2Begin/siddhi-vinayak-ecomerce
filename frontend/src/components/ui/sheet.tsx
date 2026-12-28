"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { Modal } from "./dialog";

type Props = Omit<ComponentProps<typeof Modal>, "className"> & { className?: string };

/** The drawer from the left: the menu below 1024 px. */
export function Sheet({ className, ...props }: Props) {
  return (
    <Modal
      {...props}
      className={cn(
        "inset-y-0 left-0 w-75 max-w-[calc(100vw-2.5rem)] rounded-r-dialog [--float-from:-100%,0] [--float-time:240ms]",
        className,
      )}
    />
  );
}
