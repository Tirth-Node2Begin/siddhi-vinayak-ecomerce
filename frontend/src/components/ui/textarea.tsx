import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";
import { fieldClass } from "./field";

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea rows={3} {...props} className={cn(fieldClass, "block py-2.5", className)} />;
}
