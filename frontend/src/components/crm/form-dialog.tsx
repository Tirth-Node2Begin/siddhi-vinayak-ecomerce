"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, ExternalLink } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { FormProvider, type FieldValues, type Path, type UseFormReturn } from "react-hook-form";
import { Button, buttonClass } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { ApiError } from "@/lib/api-client";
import { qk } from "@/lib/query-keys";
import { uuid } from "@/lib/uuid";
import { LeaveQuestion } from "./sticky-save-bar";

/** The same key for the same content, so "Add" pressed again after a lost answer doesn't add a second one. */
export function useIdempotencyKey() {
  const keys = useRef(new Map<string, string>());
  return (body: unknown) => {
    const content = JSON.stringify(body);
    const key = keys.current.get(content) ?? uuid();
    keys.current.set(content, key);
    return key;
  };
}

type Upload = { disabled: boolean; onWaiting: (waiting: boolean) => void };

type Props<In extends FieldValues, Out> = {
  title: string;
  description?: string;
  /** "Add category", "Save changes" */
  saveLabel: string;
  methods: UseFormReturn<In, unknown, Out>;
  /** Asks once more, with what will happen, before onSave */
  confirm?: (values: Out) => { title: string; description: string; confirmLabel: string };
  /** Sends the form and refreshes the lists. What it throws is shown in the form, which stays as it is. */
  onSave: (values: Out) => Promise<void>;
  /** After saving, and when someone closes it */
  onClose: () => void;
  /** The record was changed or deleted by someone else: get the latest and open it again, or close */
  onReload: () => Promise<void>;
  /** Fields that the API calls something else: { imageUploadId: "image" } */
  names?: Record<string, Path<In>>;
  /** `upload`: for an ImageField */
  children: (upload: Upload) => ReactNode;
};

/** A short form in a dialog: it asks before it throws anything away, saves once and keeps what was typed when that fails. */
export function FormDialog<In extends FieldValues, Out>(props: Props<In, Out>) {
  const { title, description, saveLabel, methods, confirm, onSave, onClose, onReload, names = {}, children } = props;
  const queryClient = useQueryClient();
  const id = useId();
  const [saving, setSaving] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [asking, setAsking] = useState(false);
  const [toConfirm, setToConfirm] = useState<Out>();
  const [problem, setProblem] = useState<{ message: string; code?: string; reference?: string }>();
  const focusAfter = useRef<string>(undefined);
  const { isDirty } = methods.formState;
  const unsaved = isDirty || waiting;

  // the fields are locked while saving, so the focus has to wait
  useEffect(() => {
    if (saving || !focusAfter.current) return;
    if (focusAfter.current !== "problem") methods.setFocus(focusAfter.current as Path<In>);
    focusAfter.current = undefined;
    const field = document.activeElement?.closest("form");
    if (!field || document.activeElement?.getAttribute("type") === "submit") {
      document.getElementById(`${id}-problem`)?.focus();
    }
  }, [saving, problem, id, methods]);

  function stop(next: NonNullable<typeof problem>, field = "problem") {
    focusAfter.current = field;
    setProblem(next);
  }

  async function run(action: () => Promise<void>) {
    setSaving(true);
    setProblem(undefined);
    try {
      await action();
    } catch (error) {
      const known = error instanceof ApiError ? error : new ApiError(500);
      if (known.code === "FORBIDDEN") void queryClient.invalidateQueries({ queryKey: qk.crm.me() });
      const fields = Object.entries(known.fields ?? {}).map(([key, message]) => {
        const path = names[key] ?? (key as Path<In>);
        methods.setError(path, { message });
        return path;
      });
      stop({ message: known.message, code: known.code, reference: known.requestId }, fields[0]);
    } finally {
      setSaving(false);
    }
  }

  const close = () => {
    if (saving) return;
    if (unsaved) setAsking(true);
    else onClose();
  };

  function check(values: Out) {
    if (saving) return;
    if (waiting) {
      stop({ message: "The picture isn't uploaded yet. Wait until it is done, try again or remove it." });
      return;
    }
    if (confirm) setToConfirm(values);
    else void save(values);
  }
  async function save(values: Out) {
    await run(async () => {
      await onSave(values);
      onClose();
    });
  }

  const outdated = problem?.code === "VERSION_CONFLICT" || problem?.code === "NOT_FOUND";
  return (
    <Dialog
      open
      onOpenChange={close}
      title={title}
      description={description}
      footer={
        <>
          <Button onClick={close} aria-disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form={id} variant="crm-action" loading={saving}>
            {saveLabel}
          </Button>
        </>
      }
    >
      <FormProvider {...methods}>
        <form
          id={id}
          noValidate
          onSubmit={(event) => {
            event.stopPropagation(); // the dialog can stand inside another form
            void methods.handleSubmit(check)(event);
          }}
        >
          {problem && (
            <div
              id={`${id}-problem`}
              role="alert"
              tabIndex={-1}
              className="mb-5 flex flex-col items-start gap-3 rounded-field bg-bg-muted p-3 text-sm"
            >
              <p className="flex items-start gap-2">
                <CircleAlert aria-hidden className="size-5 shrink-0 text-danger" />
                {problem.code === "NOT_FOUND" ? "This doesn't exist any more. Someone deleted it." : problem.message}
              </p>
              {problem.reference && (
                <p className="text-xs text-text-secondary">
                  Reference <span className="font-mono">{problem.reference}</span>
                </p>
              )}
              {outdated && (
                <>
                  <p>What you changed here will be lost.</p>
                  <Button onClick={() => void run(onReload)}>Load the latest version</Button>
                </>
              )}
              {problem.code === "UNAUTHENTICATED" && (
                <a href="/crm/login/" target="_blank" rel="noreferrer" className={buttonClass()}>
                  <ExternalLink aria-hidden className="size-4" />
                  Log in in another tab
                </a>
              )}
            </div>
          )}
          <fieldset disabled={saving} className="flex min-w-0 flex-col gap-5">
            {children({ disabled: saving, onWaiting: setWaiting })}
          </fieldset>
        </form>
      </FormProvider>
      {unsaved && <LeaveQuestion onLeave={onClose} />}
      {confirm && toConfirm !== undefined && (
        <ConfirmDialog
          {...confirm(toConfirm)}
          open
          onOpenChange={() => setToConfirm(undefined)}
          onConfirm={() => {
            setToConfirm(undefined);
            void save(toConfirm);
          }}
        />
      )}
      <Dialog
        open={asking}
        onOpenChange={setAsking}
        title="Close without saving?"
        description="What you changed here will be lost."
        footer={
          <>
            <Button onClick={() => setAsking(false)}>Go back</Button>
            <Button variant="danger" onClick={onClose}>
              Close without saving
            </Button>
          </>
        }
      />
    </Dialog>
  );
}
