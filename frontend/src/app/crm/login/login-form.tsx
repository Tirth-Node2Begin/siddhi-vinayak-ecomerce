"use client";

import { Eye, EyeOff } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Tooltip } from "@/components/ui/tooltip";

/** Checks nothing yet: the fields have no names, so nothing that is typed here goes anywhere. */
export function LoginForm() {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const toggle = visible ? "Hide password" : "Show password";
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        router.push("/crm/");
      }}
      className="flex flex-col gap-5"
    >
      <Field label="Email">{(attributes) => <Input {...attributes} type="email" autoComplete="username" />}</Field>
      <Field label="Password">
        {(attributes) => (
          <div className="relative">
            <Input
              {...attributes}
              type={visible ? "text" : "password"}
              autoComplete="current-password"
              className="pr-12"
            />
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
        )}
      </Field>
      <Button type="submit" variant="crm-action" className="w-full">
        Log in
      </Button>
      <p className="text-sm text-text-secondary">
        Logging in isn&apos;t built yet, so this button opens the CRM without a password.
      </p>
    </form>
  );
}
