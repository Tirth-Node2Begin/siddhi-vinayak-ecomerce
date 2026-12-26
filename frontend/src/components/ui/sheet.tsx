"use client";

import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { Modal } from "./dialog";

const SIDES = {
  left: "inset-y-0 left-0 w-75 max-w-[calc(100vw-2.5rem)] rounded-r-dialog [--float-from:-100%,0]",
  right: "inset-y-0 right-0 w-100 max-w-[calc(100vw-2.5rem)] rounded-l-dialog [--float-from:100%,0]",
  bottom: "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-dialog [--float-from:0,100%]",
};

type Props = Omit<ComponentProps<typeof Modal>, "className"> & { side: keyof typeof SIDES; className?: string };

/** A drawer: the menu on phones (left), more filters (right, or bottom on phones). */
export function Sheet({ side, className, ...props }: Props) {
  return <Modal {...props} className={cn("[--float-time:240ms]", SIDES[side], className)} />;
}
