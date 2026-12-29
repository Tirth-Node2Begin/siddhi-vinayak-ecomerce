"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Tooltip } from "@/components/ui/tooltip";

/** `what` is for the button: "Show new password" */
export function PasswordInput({ what, ...props }: Omit<ComponentProps<"input">, "type"> & { what: string }) {
  const [visible, setVisible] = useState(false);
  const toggle = `${visible ? "Hide" : "Show"} ${what}`;
  return (
    <div className="relative">
      <Input {...props} type={visible ? "text" : "password"} className="pr-12" />
      <Tooltip label={toggle}>
        <Button
          variant="ghost"
          size="icon"
          aria-label={toggle}
          className="absolute top-0 right-0"
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
        </Button>
      </Tooltip>
    </div>
  );
}
