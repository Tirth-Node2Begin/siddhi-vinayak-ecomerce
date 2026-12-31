"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, ExternalLink } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { FormProvider, useForm, type DefaultValues, type FieldValues, type Path } from "react-hook-form";
import type { z } from "zod";
import { StickySaveBar } from "@/components/crm/sticky-save-bar";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toaster";
import { ApiError, isUnclear } from "@/lib/api-client";
import { getSettings, saveSetting, type AllSettings } from "@/lib/crm-api";
import { formatDateInSentence } from "@/lib/format";
import { qk, refreshSettings } from "@/lib/query-keys";
import type { Settings, SettingsKey } from "@/shared/schemas/settings";

/** `upload`: for an ImageField */
type Upload = { disabled: boolean; onWaiting: (waiting: boolean) => void };

type Props<K extends SettingsKey, In extends FieldValues> = {
  name: K;
  title: string;
  note?: string;
  settings: AllSettings;
  schema: z.ZodType<Settings[K], In>;
  formOf: (settings: AllSettings) => In;
  children: (upload: Upload) => ReactNode;
};

/** "value.rejectReasons.1" of the API is rejectReasons.1.text here, and "value.codPincodePrefixes.1" is part of one field. */
function pathOf(field: string, values: FieldValues) {
  const path = field.replace(/^value\./, "").replace("logoUploadId", "logo");
  const [, list, index] = /^(\w+)\.(\d+)$/.exec(path) ?? [];
  if (!list) return path;
  return Array.isArray(values[list]) ? `${list}.${index}.text` : list;
}

/** One settings key: it is loaded, checked and saved on its own. */
export function SettingForm<K extends SettingsKey, In extends FieldValues>(props: Props<K, In>) {
  const { name, title, note, settings, schema, formOf, children } = props;
  const queryClient = useQueryClient();
  /** What the form started from. A save is refused when the server has something newer. */
  const [loaded, setLoaded] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [round, setRound] = useState(0); // a new one forgets a file that is still being uploaded
  const [problem, setProblem] = useState<{ message: string; code?: string; reference?: string }>();
  const focusAfter = useRef<string>(undefined);
  const methods = useForm<In, unknown, Settings[K]>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: formOf(loaded) as DefaultValues<In>,
  });
  const { reset, setError, setFocus } = methods;
  const unsaved = methods.formState.isDirty || waiting;

  // Newer data, for example after the window got the focus back. Never over something that isn't saved.
  if (!unsaved && !saving && (settings[name].updatedAt ?? "") > (loaded[name].updatedAt ?? "")) setLoaded(settings);
  useEffect(() => reset(formOf(loaded)), [loaded, formOf, reset]);

  // the fields are locked while saving, so the focus has to wait
  useEffect(() => {
    if (saving || !focusAfter.current) return;
    if (focusAfter.current !== "problem") setFocus(focusAfter.current as Path<In>);
    if (!document.activeElement?.matches("input, textarea, [role=combobox]")) {
      document.getElementById("setting-problem")?.focus();
    }
    focusAfter.current = undefined;
  }, [saving, problem, setFocus]);

  function stop(next: NonNullable<typeof problem>, field = "problem") {
    focusAfter.current = field;
    setProblem(next);
  }

  function fail(error: unknown) {
    const known = error instanceof ApiError ? error : new ApiError(500);
    if (known.code === "FORBIDDEN") void queryClient.invalidateQueries({ queryKey: qk.crm.me() });
    const wrong = Object.entries(known.fields ?? {}).map(([field, message]) => {
      const path = pathOf(field, methods.getValues());
      setError(path as Path<In>, { message });
      return path;
    });
    const message = isUnclear(known)
      ? `${known.message} It may have been saved all the same. What you typed is still here.`
      : known.message;
    stop({ message, code: known.code, reference: known.requestId }, wrong[0]);
  }

  async function run(action: () => Promise<void>) {
    setSaving(true);
    setProblem(undefined);
    try {
      await action();
    } catch (error) {
      fail(error);
    } finally {
      setSaving(false);
    }
  }

  async function save(value: Settings[K]) {
    if (saving) return;
    if (waiting) {
      stop({ message: "The picture isn't uploaded yet. Wait until it is done, try again or remove it." });
      return;
    }
    await run(async () => {
      const { logoUrl, ...saved } = await saveSetting(name, value, loaded[name].updatedAt);
      await queryClient.cancelQueries({ queryKey: qk.crm.settings() }); // an older answer on its way
      const next = { ...loaded, [name]: saved, logoUrl };
      queryClient.setQueryData<AllSettings>(qk.crm.settings(), (now) => ({ ...(now ?? next), [name]: saved, logoUrl }));
      setLoaded(next);
      void refreshSettings(queryClient);
      toast.success(`${title} settings saved.`);
    });
  }

  const loadLatest = () =>
    run(async () => {
      setLoaded(await queryClient.fetchQuery({ queryKey: qk.crm.settings(), queryFn: getSettings, staleTime: 0 }));
      setRound(round + 1);
    });

  const { updatedAt, updatedBy } = loaded[name];
  return (
    <FormProvider {...methods}>
      <form noValidate aria-label={title} onSubmit={(event) => void methods.handleSubmit(save)(event)}>
        <fieldset disabled={saving} className="flex min-w-0 flex-col gap-4 pb-4">
          {problem && (
            <Card
              id="setting-problem"
              role="alert"
              tabIndex={-1}
              className="flex scroll-mt-20 flex-col items-start gap-3"
            >
              <p className="flex items-start gap-2">
                <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
                {problem.message}
              </p>
              {problem.reference && (
                <p className="text-xs text-text-secondary">
                  Reference <span className="font-mono">{problem.reference}</span>
                </p>
              )}
              {problem.code === "VERSION_CONFLICT" && (
                <>
                  <p className="text-sm">What you changed here will be lost.</p>
                  <Button onClick={() => void loadLatest()}>Load the latest version</Button>
                </>
              )}
              {problem.code === "UNAUTHENTICATED" && (
                <a href="/crm/login/" target="_blank" rel="noreferrer" className={buttonClass()}>
                  <ExternalLink aria-hidden className="size-4" />
                  Log in in another tab
                </a>
              )}
            </Card>
          )}
          <Card className="flex flex-col gap-5">
            <div>
              <CardTitle>{title}</CardTitle>
              {note && <p className="mt-1 text-sm text-text-secondary">{note}</p>}
              <p className="mt-1 text-sm text-text-secondary">
                {updatedAt && updatedBy
                  ? `Last saved ${formatDateInSentence(updatedAt)} by ${updatedBy}`
                  : "Nobody has changed these starting values yet."}
              </p>
            </div>
            <Fragment key={round}>{children({ disabled: saving, onWaiting: setWaiting })}</Fragment>
          </Card>
        </fieldset>
        {unsaved && (
          <StickySaveBar
            saveLabel="Save"
            saving={saving}
            onDiscard={() => {
              reset(formOf(loaded));
              setRound(round + 1);
              setProblem(undefined);
              document.querySelector("h1")?.focus({ preventScroll: true }); // the bar goes away
            }}
          />
        )}
      </form>
    </FormProvider>
  );
}
