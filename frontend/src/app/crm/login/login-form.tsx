"use client";

import { Eye, EyeOff } from "lucide-react";
import { useEffect, useState, type SubmitEvent } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Tooltip } from "@/components/ui/tooltip";
import { ApiError } from "@/lib/api-client";
import { logIn, logOut } from "@/lib/crm-api";

/** Only a CRM page can be next, whatever someone wrote into the address. */
export function nextPage(search: string) {
  const next = new URLSearchParams(search).get("next") ?? "";
  return /^\/crm\/(?!login)/.test(next) ? next : "/crm/";
}

export function LoginForm() {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError>();
  const toggle = visible ? "Hide password" : "Show password";

  // "Log out" leads here with ?logout=1
  useEffect(() => {
    if (!new URLSearchParams(location.search).has("logout")) return;
    // without ?logout=1, or Back would log the next person out again
    const done = () => history.replaceState(null, "", location.pathname);
    logOut().then(done, (reason) => {
      if (reason.status === 401) done();
      else setError(new ApiError(0, { message: "Couldn't log you out. Reload this page to try again." }));
    });
  }, []);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setBusy(true);
    setError(undefined);
    try {
      await logIn(String(values.get("email")), String(values.get("password")));
      // a new document, so nothing of an earlier login stays in memory
      location.assign(nextPage(location.search));
    } catch (reason) {
      setError(reason instanceof ApiError ? reason : new ApiError(0));
      setBusy(false);
    }
  }

  return (
    // post: if the script hasn't started yet, the password must not end up in the address
    <form method="post" noValidate onSubmit={submit} className="flex flex-col gap-5">
      <Field label="Email" error={error?.fields?.email}>
        {(attributes) => <Input {...attributes} name="email" type="email" autoComplete="username" />}
      </Field>
      <Field label="Password" error={error?.fields?.password}>
        {(attributes) => (
          <div className="relative">
            <Input
              {...attributes}
              name="password"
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
      {error && !error.fields && (
        <p role="alert" className="text-sm text-danger">
          {error.message}
        </p>
      )}
      <Button type="submit" variant="crm-action" loading={busy} className="w-full">
        Log in
      </Button>
    </form>
  );
}
