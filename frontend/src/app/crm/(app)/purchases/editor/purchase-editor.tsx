"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Controller,
  FormProvider,
  useForm,
  useFormContext,
  useWatch,
  type FieldErrors,
  type FieldPath,
} from "react-hook-form";
import { useIdempotencyKey } from "@/components/crm/form-dialog";
import { KeyValueList } from "@/components/crm/key-value-list";
import { PageHeader } from "@/components/crm/page-header";
import { StatusBadge } from "@/components/crm/status-badge";
import { StickySaveBar } from "@/components/crm/sticky-save-bar";
import { VendorPicker } from "@/components/crm/vendor-picker";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toaster";
import { usePermissions } from "@/hooks/use-permissions";
import { ApiError, isUnclear } from "@/lib/api-client";
import {
  cancelPurchase,
  createPurchase,
  getPurchase,
  receivePurchase,
  updatePurchase,
  type PurchaseDetail,
  type PurchaseFields,
} from "@/lib/crm-api";
import { dateHint, formatMoney, formatQuantity } from "@/lib/format";
import { qk, refreshPurchases, refreshReceipt } from "@/lib/query-keys";
import { purchaseSchema, today, type PurchaseForm } from "@/shared/schemas/purchase";
import { Columns, Section } from "../../products/editor/parts";
import { lastPurchaseList } from "../last-list";
import { EMPTY, purchaseFields, toForm, totalsOf } from "./form";
import { InvoiceFile, type Waiting } from "./invoice-file";
import { Lines } from "./lines";
import { historyRows, PurchaseRecord, Totals } from "./purchase-record";

/** What the server has of it */
type SavedDraft = Pick<PurchaseDetail, "id" | "version" | "purchaseNumber">;

type Problem = {
  /** receive: it can be tried again as it is */
  kind: "conflict" | "receive" | "login" | "other";
  message: string;
  reference?: string;
};

const WAITING = {
  running: "The invoice file is still being uploaded. Save when it is done.",
  failed: "The invoice file isn't uploaded. Try it again or remove it, then save.",
};

const isConflict = (error: ApiError) => ["VERSION_CONFLICT", "INVALID_STATUS_TRANSITION"].includes(error.code);

/** The words for a save that failed. Nothing that was typed is lost in any of these. */
function problemOf(reason: unknown): Problem {
  const error = reason instanceof ApiError ? reason : new ApiError(500);
  const reference = error.requestId;
  if (isConflict(error)) {
    const why = error.code === "VERSION_CONFLICT" ? "Someone else changed this purchase." : error.message;
    const message = `${why} What you typed is still here, but it can't be saved over that. Loading the latest version replaces it.`;
    return { kind: "conflict", message, reference };
  }
  if (error.status === 401) {
    const message = "You are logged out. What you typed is still here: log in again in another tab, then save.";
    return { kind: "login", message, reference };
  }
  if (error.code === "NETWORK") {
    const message = "No connection to the server. What you typed is still here. Check your internet and save again.";
    return { kind: "other", message };
  }
  const message = error.fields ? "Some of it needs a change. The fields are marked." : error.message;
  return { kind: "other", message, reference };
}

/** The draft is saved; only adding it to the stock went wrong. */
function notReceived(number: string, reason: unknown): Problem {
  const error = reason instanceof ApiError ? reason : new ApiError(500);
  const reference = error.requestId;
  if (isConflict(error)) return { kind: "conflict", message: `${number} is not received. ${error.message}`, reference };
  if (isUnclear(reason)) {
    const message = `${number} is saved, but the server didn't say whether it is received. Try again: the stock is never added twice.`;
    return { kind: "receive", message, reference };
  }
  const message = `${number} is saved as a draft, but not received. ${error.message}`;
  return { kind: error.status === 401 ? "login" : "receive", message, reference };
}

/** From a field in the request to the same one in the form */
const inForm = (field: string) => ({ vendorId: "vendor", invoiceUploadId: "invoice" })[field] ?? field;

export function PurchaseEditor({ purchase }: { purchase: PurchaseDetail | null }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canManage = can("purchases.manage");

  // What the server has, as far as this page knows. `loaded` is the answer it came from.
  const [saved, setSaved] = useState<SavedDraft | null>(purchase);
  const [loaded, setLoaded] = useState(purchase);
  const [adding] = useState(purchase === null); // also after a first save whose receipt went wrong
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const [receiving, setReceiving] = useState<PurchaseDetail>();
  const [toReceive, setToReceive] = useState<PurchaseDetail>(); // after a receipt that failed
  const [cancelling, setCancelling] = useState(false);
  const [waiting, setWaiting] = useState<Waiting>(null);
  const [round, setRound] = useState(0); // a new one forgets the file that is still being uploaded
  const focusAfter = useRef<string>(undefined);
  const createKey = useIdempotencyKey();
  const receiveKey = useIdempotencyKey();
  /** What was sent last and got no clear answer */
  const unsure = useRef("");

  const methods = useForm<PurchaseForm>({
    resolver: zodResolver(purchaseSchema),
    mode: "onTouched",
    defaultValues: purchase ? toForm(purchase) : EMPTY,
  });
  const { reset, setError, setFocus, handleSubmit } = methods;
  const { isDirty } = methods.formState;

  function load(fresh: PurchaseDetail) {
    setSaved(fresh);
    setLoaded(fresh);
    reset(toForm(fresh));
  }

  // Newer data, for example after the window got the focus back. Never over something that isn't saved.
  if (purchase && purchase !== loaded && !isDirty && !busy && purchase.version >= (saved?.version ?? 0)) {
    setSaved(purchase);
    setLoaded(purchase);
  }
  useEffect(() => {
    if (loaded) reset(toForm(loaded));
  }, [loaded, reset]);

  // the fields are locked while saving, so the focus has to wait
  useEffect(() => {
    if (busy || !focusAfter.current) return;
    if (focusAfter.current === "problem") document.getElementById("problem")?.focus();
    else setFocus(focusAfter.current as FieldPath<PurchaseForm>);
    focusAfter.current = undefined;
  }, [busy, problem, setFocus]);

  const title = saved?.purchaseNumber ?? "Add purchase";
  useEffect(() => {
    document.title = `${title} | Siddhi Vinayak CRM`;
  }, [title]);

  const status = saved && (purchase?.status ?? "DRAFT");
  const readOnly = purchase !== null && (!canManage || (status !== "DRAFT" && !isDirty));

  function stop(next: Problem) {
    setProblem(next);
    focusAfter.current ??= "problem";
  }

  function fail(reason: unknown, next: Problem) {
    if (reason instanceof ApiError) {
      for (const [field, message] of Object.entries(reason.fields ?? {})) {
        const path = inForm(field);
        setError(path as FieldPath<PurchaseForm>, { message });
        // the SKU of a line is no field, so its quantity gets the focus
        if (path !== "invoice" && path !== "items") focusAfter.current ??= path.replace(/variantId$/, "quantity");
      }
      if (reason.code === "FORBIDDEN") void queryClient.invalidateQueries({ queryKey: qk.crm.me() });
    }
    stop(next);
  }

  /** The button that was pressed goes away or was locked, and with it the focus. */
  const keepFocus = () =>
    setTimeout(() => {
      if (document.activeElement === document.body) document.querySelector("h1")?.focus({ preventScroll: true });
    }, 300);

  /** After adding one, the list, without the old filters, which could hide it. The page stays locked until then. */
  function finish() {
    if (adding) return router.replace("/crm/purchases/");
    setBusy(false);
    keepFocus();
  }

  /** What the server has now, in the form too */
  async function loadLatest(id: string) {
    const fresh = await queryClient.fetchQuery({
      queryKey: qk.crm.purchase(id),
      queryFn: () => getPurchase(id),
      staleTime: 0,
    });
    if (!fresh) throw new ApiError(404, { code: "NOT_FOUND", message: "This purchase doesn't exist any more." });
    load(fresh);
    return fresh;
  }

  function opened(draft: SavedDraft) {
    setSaved(draft);
    // From now on it exists: reloading the page or sharing the address must find it. The page stays as it is.
    window.history.replaceState(null, "", `/crm/purchases/view/?id=${draft.id}`);
  }

  async function add(fields: PurchaseFields) {
    const body = JSON.stringify(fields);
    if (unsure.current && unsure.current !== body) {
      // The one before may have arrived after all. Its key brings back that draft instead of making a second one.
      const before: PurchaseFields = JSON.parse(unsure.current);
      let draft: SavedDraft | undefined;
      try {
        draft = await createPurchase(before, createKey(before));
      } catch (error) {
        if (!(error instanceof ApiError && error.fields)) throw error; // with fields it was refused, so it was never saved
      }
      unsure.current = "";
      if (draft) {
        opened(draft);
        return update(draft, fields);
      }
    }
    try {
      return await createPurchase(fields, createKey(fields));
    } catch (error) {
      if (isUnclear(error)) unsure.current = body;
      throw error;
    }
  }

  async function update({ id, version }: SavedDraft, fields: PurchaseFields) {
    try {
      return await updatePurchase(id, { version, ...fields });
    } catch (error) {
      // the edit before this one may have arrived after all; then this one goes on top of it
      if (error instanceof ApiError && error.code === "VERSION_CONFLICT" && unsure.current) {
        const now = await getPurchase(id);
        const isOurs = now?.version === version + 1 && JSON.stringify(purchaseFields(toForm(now))) === unsure.current;
        if (isOurs) return updatePurchase(id, { version: now.version, ...fields });
      }
      if (isUnclear(error)) unsure.current = JSON.stringify(fields);
      throw error;
    }
  }

  /** Saves the form if there is something to save. false: it isn't saved, and the page says why. */
  async function store(form: PurchaseForm): Promise<SavedDraft | false> {
    if (waiting) {
      stop({ kind: "other", message: WAITING[waiting] });
      return false;
    }
    setProblem(undefined);
    if (saved && !isDirty) return saved;
    setBusy(true);
    try {
      const fields = purchaseFields(form);
      const next = saved ? await update(saved, fields) : await add(fields);
      unsure.current = "";
      if (saved) setSaved(next);
      else opened(next);
      reset(form);
      return next;
    } catch (error) {
      fail(error, problemOf(error));
      setBusy(false);
      return false;
    }
  }

  async function saveDraft(form: PurchaseForm) {
    const draft = await store(form);
    if (!draft) return;
    // when that fails, it is saved all the same
    await Promise.all([refreshPurchases(queryClient), loadLatest(draft.id).catch(() => {})]);
    toast.success(`${draft.purchaseNumber} saved as a draft.`);
    finish();
  }

  async function askToReceive(form: PurchaseForm) {
    const draft = await store(form);
    if (!draft) return;
    setBusy(true);
    try {
      const [, fresh] = await Promise.all([refreshPurchases(queryClient), loadLatest(draft.id)]);
      if (fresh.status === "DRAFT") setReceiving(fresh);
      else void refreshReceipt(queryClient); // received meanwhile, and the page shows it now
    } catch (error) {
      const why = error instanceof ApiError ? error.message : "It couldn't be loaded.";
      stop({ kind: "other", message: `${draft.purchaseNumber} is saved as a draft, but not received. ${why}` });
    } finally {
      setBusy(false);
    }
  }

  /** So the page shows it at once, whatever the next answer brings */
  const show = (id: string, now: Partial<PurchaseDetail>) =>
    queryClient.setQueryData<PurchaseDetail | null>(qk.crm.purchase(id), (old) => old && { ...old, ...now });

  async function receive(draft: PurchaseDetail) {
    const { id, version, purchaseNumber } = draft;
    setBusy(true);
    setProblem(undefined);
    try {
      const done = await receivePurchase(id, version, receiveKey({ id, version }));
      show(id, { status: done.status, version: done.version });
      await refreshReceipt(queryClient);
      toast.success(`${purchaseNumber} received. The stock is updated.`);
      finish();
    } catch (error) {
      setToReceive(draft);
      fail(error, notReceived(purchaseNumber, error));
      setBusy(false);
    } finally {
      setReceiving(undefined);
    }
  }

  async function cancel({ id, version, purchaseNumber }: SavedDraft) {
    setBusy(true);
    setProblem(undefined);
    try {
      const done = await cancelPurchase(id, version);
      reset();
      show(id, { status: done.status, version: done.version });
      await refreshPurchases(queryClient);
      toast.success(`${purchaseNumber} cancelled.`);
      keepFocus();
    } catch (error) {
      fail(error, problemOf(error));
    } finally {
      setCancelling(false);
      setBusy(false);
    }
  }

  async function reload(id: string) {
    setBusy(true);
    try {
      await loadLatest(id);
      setRound(round + 1);
      setProblem(undefined);
      keepFocus();
    } catch {
      toast.error("Couldn't load the latest version. What you typed is still here.");
    } finally {
      setBusy(false);
    }
  }

  const onInvalid = (errors: FieldErrors<PurchaseForm>) => {
    // the other fields get the focus by themselves
    const others = errors.vendor || errors.vendorInvoiceNumber || errors.vendorInvoiceDate || errors.notes;
    if (!others && !Array.isArray(errors.items)) document.getElementById("add-sku")?.focus();
  };
  // a second click can come before the buttons show that they are busy
  const submitting = useRef(false);
  async function submit(action: (form: PurchaseForm) => Promise<void>) {
    if (submitting.current) return;
    submitting.current = true;
    await handleSubmit(action, onInvalid)().finally(() => (submitting.current = false));
  }

  const notes = {
    DRAFT: "A draft: it isn't in the stock yet.",
    RECEIVED: "It is in the stock. To correct a quantity, adjust that SKU in Inventory and say why in the note.",
    CANCELLED: "It never changed the stock.",
  };

  return (
    <>
      <PageHeader
        back={{ href: lastPurchaseList(), label: "Purchases" }}
        title={title}
        badge={status && <StatusBadge status={status} />}
        note={status ? notes[status] : "It is saved as a draft first. The stock changes when you receive it."}
      />
      {readOnly ? (
        <PurchaseRecord purchase={purchase} />
      ) : (
        <FormProvider {...methods}>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit(saveDraft);
            }}
          >
            <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4 pb-4">
              {problem && (
                <Card id="problem" role="alert" tabIndex={-1} className="flex flex-col items-start gap-3">
                  <p className="flex items-start gap-2">
                    <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
                    {problem.message}
                  </p>
                  {problem.reference && (
                    <p className="text-xs text-text-secondary">
                      Reference <span className="font-mono">{problem.reference}</span>
                    </p>
                  )}
                  {problem.kind === "conflict" && saved && (
                    <Button onClick={() => void reload(saved.id)}>Load the latest version</Button>
                  )}
                  {/* what was changed since has to be saved first, with Receive stock below */}
                  {problem.kind === "receive" && !isDirty && !waiting && (
                    <Button onClick={() => setReceiving(toReceive)}>Try to receive it again</Button>
                  )}
                  {problem.kind === "login" && (
                    <a href="/crm/login/" target="_blank" rel="noreferrer" className={buttonClass()}>
                      <ExternalLink aria-hidden className="size-4" />
                      Log in in another tab
                    </a>
                  )}
                </Card>
              )}
              <Columns
                main={
                  <>
                    <Bill />
                    <Lines />
                  </>
                }
                side={
                  <>
                    <LiveTotals />
                    <Section title="Invoice file">
                      <InvoiceFile key={round} disabled={busy} onWaiting={setWaiting} />
                    </Section>
                    <Section
                      title="Stock"
                      note="Receive the purchase when the goods are here. What you changed is saved first."
                    >
                      <div className="flex flex-col gap-3">
                        <Button
                          // while something isn't saved, the main button is the one in the bar
                          variant={isDirty ? "secondary" : "crm-action"}
                          loading={busy}
                          onClick={() => void submit(askToReceive)}
                        >
                          Receive stock
                        </Button>
                        {saved && (
                          <Button variant="ghost" disabled={busy} onClick={() => setCancelling(true)}>
                            Cancel draft
                          </Button>
                        )}
                      </div>
                      {purchase && <KeyValueList rows={historyRows(purchase)} />}
                    </Section>
                  </>
                }
              />
            </fieldset>
            {(isDirty || waiting) && (
              <StickySaveBar
                saveLabel="Save draft"
                saving={busy}
                onDiscard={() => {
                  reset();
                  setRound(round + 1);
                  setProblem(undefined);
                  keepFocus();
                }}
              />
            )}
          </form>
        </FormProvider>
      )}
      {receiving && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (open || busy) return;
            setReceiving(undefined);
            keepFocus();
          }}
          title={`Receive ${receiving.purchaseNumber}?`}
          description="These quantities are added to the stock, and each cost becomes the latest cost of its SKU. You can't edit this purchase afterwards."
          confirmLabel="Receive stock"
          loading={busy}
          onConfirm={() => void receive(receiving)}
        >
          <ul className="flex flex-col divide-y divide-border rounded-field bg-bg-muted px-3 text-sm">
            {receiving.items.map((item) => (
              <li key={item.variantId} className="flex justify-between gap-4 py-2.5">
                <span className="min-w-0 wrap-anywhere">
                  {item.productName}
                  <span className="block text-xs text-text-secondary">
                    {item.variantLabel} · <span className="font-mono">{item.sku}</span>
                  </span>
                </span>
                <span className="shrink-0 text-right font-semibold tabular-nums">
                  +{formatQuantity(item.quantity, item.unit)}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 flex justify-between gap-4 px-3 font-semibold tabular-nums">
            <span>Total</span>
            {formatMoney(receiving.totalPaise)}
          </p>
        </ConfirmDialog>
      )}
      {saved && (
        <ConfirmDialog
          open={cancelling}
          onOpenChange={(open) => !busy && setCancelling(open)}
          title={`Cancel ${saved.purchaseNumber}?`}
          description={`The stock stays as it is, and the invoice number can be used again. You can't open the draft again afterwards.${isDirty ? " What you changed and didn't save is lost." : ""}`}
          confirmLabel="Cancel draft"
          danger
          loading={busy}
          onConfirm={() => void cancel(saved)}
        />
      )}
    </>
  );
}

function Bill() {
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<PurchaseForm>();
  const day = useWatch({ control, name: "vendorInvoiceDate" });
  return (
    <Section title="Vendor's invoice">
      <Field label="Vendor" error={errors.vendor?.message}>
        {(attributes) => (
          <Controller
            control={control}
            name="vendor"
            render={({ field: { ref, value, onChange, onBlur } }) => (
              <VendorPicker
                {...attributes}
                {...{ ref, value, onBlur }}
                onChange={({ id, name, gstin, isActive }) => onChange({ id, name, gstin, isActive })}
              />
            )}
          />
        )}
      </Field>
      <div className="grid items-start gap-5 @lg:grid-cols-2">
        <Field label="Invoice number" error={errors.vendorInvoiceNumber?.message}>
          {(attributes) => (
            <Input
              {...attributes}
              {...register("vendorInvoiceNumber")}
              aria-required
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
            />
          )}
        </Field>
        <Field label="Invoice date" error={errors.vendorInvoiceDate?.message}>
          {(attributes) => (
            <>
              <Input {...attributes} {...register("vendorInvoiceDate")} aria-required type="date" max={today()} />
              {day && !errors.vendorInvoiceDate && <p className="text-sm text-text-muted">{dateHint(day)}</p>}
            </>
          )}
        </Field>
      </div>
      <Field label="Notes" error={errors.notes?.message}>
        {(attributes) => <Textarea {...attributes} {...register("notes")} />}
      </Field>
    </Section>
  );
}

function LiveTotals() {
  const { control } = useFormContext<PurchaseForm>();
  const totals = totalsOf(useWatch({ control, name: "items" }));
  return (
    <Section title="Totals">
      <Totals {...totals} />
      {totals.incomplete > 0 && (
        <p className="text-sm text-text-secondary">
          {totals.incomplete === 1 ? "One line isn't" : `${totals.incomplete} lines aren't`} complete yet and{" "}
          {totals.incomplete === 1 ? "is" : "are"} not in it.
        </p>
      )}
    </Section>
  );
}
