"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, ExternalLink } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FormProvider, useForm, type FieldPath } from "react-hook-form";
import { PageHeader } from "@/components/crm/page-header";
import { ProductStateBadge } from "@/components/crm/product-state-badge";
import { StickySaveBar } from "@/components/crm/sticky-save-bar";
import { Button, buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getProduct, setProductState, type Category, type ProductDetail, type ProductState } from "@/lib/crm-api";
import { formatDateInSentence } from "@/lib/format";
import { qk, refreshProductLists } from "@/lib/query-keys";
import { productPricesSchema, productSchema, type ProductForm } from "@/shared/schemas/product";
import { lastProductList } from "../last-list";
import { Basics } from "./basics";
import { Checklist, FormChecklist } from "./checklist";
import { BasicDetails, PhotoDetails, SpecDetails, TaxDetails, VariantDetails, VisibilityDetails } from "./details";
import { publishChecks, toForm } from "./form";
import { Columns, scrollToSide } from "./parts";
import { Photos } from "./photos";
import { baselineOf, NOTHING_SAVED, SaveError, saveProduct } from "./save-product";
import { Specs } from "./specs";
import { Tax } from "./tax";
import { Variants } from "./variants";
import { Visibility } from "./visibility";

type Action = "unpublish" | "archive" | "restore";

type Problem = {
  kind: "conflict" | "publish" | "login" | "other";
  message: string;
  reference?: string;
  /** What this attempt did save */
  done?: string[];
  /** What the server misses although the form has it */
  missing?: string[];
};

/** Below the main column on a narrow screen, so a long way down */
function goToVisibility() {
  const heading = document.getElementById("visibility")!;
  scrollToSide(heading);
  heading.focus({ preventScroll: true });
}

const missingIn = (form: ProductForm) => publishChecks(form).filter((check) => !check.done);

/** The words for a failed save. Nothing that was typed is lost in any of these. */
function problemOf({ reason, done }: SaveError, form: ProductForm): Problem {
  const error = reason instanceof ApiError ? reason : new ApiError(500);
  const common = { done, reference: error.requestId };
  if (error.code === "VERSION_CONFLICT") {
    const who = error.updatedBy ? ` by ${error.updatedBy}` : "";
    const when = error.updatedAt ? ` at ${formatDateInSentence(error.updatedAt)}` : "";
    const message = `This product was changed${who}${when}. What you typed is still here, but it can't be saved over that. Reload to see the latest.`;
    return { ...common, kind: "conflict", message };
  }
  // someone archived it meanwhile
  if (error.code === "INVALID_STATUS_TRANSITION") {
    const message = `${error.message} What you typed is still here, but it can't be saved. Reload to see the latest.`;
    return { ...common, kind: "conflict", message };
  }
  if (error.code === "PUBLISH_CHECK_FAILED") {
    const known = missingIn(form).map(({ key }) => key);
    const missing = error.missing?.filter((key) => !known.includes(key));
    return { ...common, kind: "publish", message: error.message, missing };
  }
  if (error.status === 401) {
    const message = "You are logged out. What you typed is still here: log in again in another tab, then save.";
    return { ...common, kind: "login", message };
  }
  if (error.code === "NETWORK") {
    const message = "No connection to the server. What you typed is still here. Check your internet and save again.";
    return { ...common, kind: "other", message };
  }
  const message = error.fields ? "Some of it needs a change. The fields are marked." : error.message;
  return { ...common, kind: "other", message };
}

const ASK = {
  unpublish: {
    title: "Take this product off the website?",
    description: "Buyers can't find or order it any more. It stays here as a draft, and old orders keep it.",
    confirmLabel: "Take off the website",
  },
  archive: {
    title: "Archive this product?",
    description:
      "It leaves the website and the product list. Stock and old orders stay. You can restore it later as a draft.",
    confirmLabel: "Archive product",
  },
  reload: {
    title: "Reload the product?",
    description: "Your changes that are not saved yet will be lost.",
    confirmLabel: "Reload",
  },
};

const AFTER = {
  publish: { state: "published", words: "is on the website now." },
  unpublish: { state: "draft", words: "is off the website. It is a draft again." },
  archive: { state: "archived", words: "archived." },
  restore: { state: "draft", words: "restored as a draft." },
} as const satisfies Record<string, { state: ProductState; words: string }>;

type Props = {
  /** null while adding one; then what is saved of it, as soon as it is there */
  product: ProductDetail | null;
  categories: Category[];
  gstRates: number[];
};

export function ProductEditor({ product, categories, gstRates }: Props) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const canEdit = can("catalog.edit");
  const canPrice = can("prices.edit");

  // What the server has, as far as this page knows. `loaded` is the answer it came from.
  const [baseline, setBaseline] = useState(() => (product ? baselineOf(product) : NOTHING_SAVED));
  const [loaded, setLoaded] = useState(product);
  const [adding] = useState(product === null); // also after a first save that only half worked
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const [asking, setAsking] = useState<keyof typeof ASK>("reload");
  const [isAsking, setIsAsking] = useState(false);
  const [running, setRunning] = useState(0);
  const [round, setRound] = useState(0); // a new one forgets the files that are still being uploaded
  const focusAfter = useRef<string>(undefined);

  const methods = useForm<ProductForm>({
    resolver: zodResolver(canEdit ? productSchema : productPricesSchema),
    mode: "onTouched",
    defaultValues: baseline.form,
  });
  const { reset, setError, setFocus, handleSubmit } = methods;
  const { isDirty } = methods.formState;

  function load(fresh: ProductDetail) {
    const next = baselineOf(fresh);
    setLoaded(fresh);
    setBaseline(next);
    reset(next.form);
  }

  // Newer data, for example after the window got the focus back. Never over something that isn't saved.
  if (product && product !== loaded && !isDirty && !busy && product.version >= baseline.version) {
    setLoaded(product);
    setBaseline(baselineOf(product));
  }
  useEffect(() => {
    if (loaded) reset(toForm(loaded));
  }, [loaded, reset]);

  // the fields are locked while saving, so the focus has to wait
  useEffect(() => {
    if (busy || !focusAfter.current) return;
    if (focusAfter.current === "problem") document.getElementById("problem")?.focus();
    else setFocus(focusAfter.current as FieldPath<ProductForm>);
    focusAfter.current = undefined;
  }, [busy, problem, setFocus]);

  const title = baseline.form.name;
  useEffect(() => {
    if (title) document.title = `${title} | Siddhi Vinayak CRM`;
  }, [title]);

  const state = baseline.id === null ? null : (product?.state ?? "draft");
  const readOnly = product !== null && ((!canEdit && !canPrice) || (product.state === "archived" && !isDirty));

  /** Someone who can only change prices gets the rest as text */
  const asText = canEdit ? null : product;

  function stop(next: Problem) {
    setProblem(next);
    focusAfter.current ??= "problem";
  }

  function fail(error: unknown, form: ProductForm) {
    const failure = error instanceof SaveError ? error : new SaveError(error, [], (field) => field);
    const { reason, fieldInForm } = failure;
    if (reason instanceof ApiError) {
      for (const [field, message] of Object.entries(reason.fields ?? {})) {
        const path = fieldInForm(field);
        setError(path as FieldPath<ProductForm>, { message });
        focusAfter.current ??= path;
      }
    }
    stop(problemOf(failure, form));
  }

  /** The button that was pressed goes away or was locked, and with it the focus. */
  const keepFocus = () =>
    setTimeout(() => {
      if (document.activeElement === document.body) document.querySelector("h1")?.focus({ preventScroll: true });
    }, 300);

  /** Gets what the server has now. When that fails, what was saved is saved all the same. */
  async function refresh(id: string, after: { state?: ProductState; load: boolean }) {
    const queryKey = qk.crm.product(id);
    void refreshProductLists(queryClient);
    await queryClient.cancelQueries({ queryKey });
    if (after.state) {
      queryClient.setQueryData<ProductDetail | null>(queryKey, (old) => old && { ...old, state: after.state! });
    }
    try {
      const fresh = await queryClient.fetchQuery({ queryKey, queryFn: () => getProduct(id), staleTime: 0 });
      if (fresh && after.load) load(fresh);
      return true;
    } catch {
      return false;
    }
  }

  async function save(form: ProductForm, publish: boolean) {
    if (running > 0) {
      stop({ kind: "other", message: "Files are still being uploaded. Save when they are done." });
      return;
    }
    if ((publish || state === "published") && missingIn(form).length > 0) {
      const message = publish
        ? "Something is missing before the website can show this product. The list under Visibility says what."
        : "This product is on the website and can't be left incomplete. Add what is missing, or take it off the website first.";
      stop({ kind: "publish", message });
      return;
    }
    setBusy(true);
    setProblem(undefined);
    let leaving = false;
    let base = baseline;
    try {
      base = await saveProduct(baseline, form, {
        canEdit,
        canPrice,
        publish,
        onSaved: (next) => {
          // From now on it exists: reloading the page or sharing the address must find it. The page stays as it is.
          if (base.id === null && next.id) {
            window.history.replaceState(null, "", `/crm/products/view/?id=${next.id}`);
          }
          base = next;
          setBaseline(next);
        },
      });
      reset(base.form);
      await refresh(base.id!, { state: publish ? "published" : undefined, load: true });
      const words = publish ? AFTER.publish.words : baseline.id === null ? "saved as a draft." : "saved.";
      toast.success(`${base.form.name} ${words}`);
      if (adding) {
        leaving = true;
        router.replace("/crm/products/"); // without the old filters, which could hide the new one
      } else keepFocus();
    } catch (error) {
      // the bar and the question before leaving go by what is still not saved
      reset(base.form);
      reset(form, { keepDefaultValues: true });
      fail(error, form);
      const loggedOut = error instanceof SaveError && error.reason instanceof ApiError && error.reason.status === 401;
      if (base.id && base !== baseline) {
        void refreshProductLists(queryClient);
        // not when logged out: that would lead to the login page
        if (!loggedOut) void queryClient.invalidateQueries({ queryKey: qk.crm.product(base.id) });
      }
    } finally {
      if (!leaving) setBusy(false); // locked until the list is there
    }
  }

  async function changeState(action: Action) {
    const { id, version } = baseline;
    setBusy(true);
    setProblem(undefined);
    try {
      const saved = await setProductState(id!, action, version);
      setBaseline({ ...baseline, version: saved.version });
      await refresh(id!, { state: AFTER[action].state, load: !isDirty });
      toast.success(`${title} ${AFTER[action].words}`);
      keepFocus();
    } catch (error) {
      fail(error, methods.getValues());
    } finally {
      setBusy(false);
      setIsAsking(false);
    }
  }

  async function reload() {
    setBusy(true);
    const worked = await refresh(baseline.id!, { load: true });
    setBusy(false);
    setIsAsking(false);
    if (worked) {
      setRound(round + 1);
      setProblem(undefined);
    } else {
      toast.error("Couldn't load the latest version. Your changes are still here.");
    }
  }

  function ask(question: keyof typeof ASK) {
    setAsking(question);
    setIsAsking(true);
  }

  const submit = (publish: boolean) => handleSubmit((form) => save(form, publish));

  const missing = missingIn(baseline.form).length;
  const notes: Record<ProductState, ReactNode> = {
    draft:
      missing > 0 ? (
        <>
          Not on the website yet. {missing === 1 ? "One thing is" : `${missing} things are`} missing,{" "}
          <button
            type="button"
            onClick={goToVisibility}
            className="cursor-pointer rounded-field font-semibold hover:bg-bg-muted"
          >
            see Visibility
          </button>
          .
        </>
      ) : (
        `Not on the website yet. Nothing is missing${canEdit ? ": turn on “Show on website” when it is ready" : ""}.`
      ),
    published: readOnly ? "On the website. Buyers can see it." : "On the website. What you save is visible to buyers.",
    archived: `Not on the website and not in the product list.${canEdit ? " Restore it to change it." : ""}`,
  };

  const problemCard = problem && (
    <Card id="problem" role="alert" tabIndex={-1} className="flex flex-col items-start gap-3">
      <p className="flex items-start gap-2">
        <CircleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />
        {problem.message}
      </p>
      {!!problem.done?.length && <p className="text-sm">Already saved: {problem.done.join(", ")}.</p>}
      {problem.reference && (
        <p className="text-xs text-text-secondary">
          Reference <span className="font-mono">{problem.reference}</span>
        </p>
      )}
      {problem.kind === "conflict" && <Button onClick={() => ask("reload")}>Reload</Button>}
      {problem.kind === "publish" && (
        <div className="flex flex-wrap gap-3">
          <Button onClick={goToVisibility}>Show what is missing</Button>
          {state === "published" && <Button onClick={() => ask("unpublish")}>Take off the website</Button>}
        </div>
      )}
      {problem.kind === "login" && (
        <a href="/crm/login/" target="_blank" rel="noreferrer" className={buttonClass()}>
          <ExternalLink aria-hidden className="size-4" />
          Log in in another tab
        </a>
      )}
    </Card>
  );

  const question = (
    <ConfirmDialog
      {...ASK[asking]}
      open={isAsking}
      onOpenChange={(open) => !busy && setIsAsking(open)}
      danger
      loading={busy}
      onConfirm={() => void (asking === "reload" ? reload() : changeState(asking))}
    />
  );

  return (
    <>
      <PageHeader
        back={{ href: lastProductList(), label: "Products" }}
        title={title || "Add product"}
        badge={state && <ProductStateBadge state={state} />}
        note={state ? notes[state] : "It is saved as a draft first. Only staff can see a draft."}
        actions={
          readOnly &&
          canEdit && (
            <Button variant="crm-action" loading={busy} onClick={() => void changeState("restore")}>
              Restore as draft
            </Button>
          )
        }
      />
      {readOnly ? (
        <div className="flex flex-col gap-4">
          {problemCard}
          <Columns
            main={
              <>
                <BasicDetails product={product} />
                <VariantDetails product={product} />
                <SpecDetails product={product} />
              </>
            }
            side={
              <>
                <VisibilityDetails product={product}>
                  {state === "draft" && <Checklist checks={publishChecks(baseline.form)} />}
                </VisibilityDetails>
                <PhotoDetails product={product} />
                <TaxDetails product={product} />
              </>
            }
          />
        </div>
      ) : (
        <FormProvider {...methods}>
          <form noValidate onSubmit={(event) => void submit(false)(event)}>
            <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4 pb-4">
              {problemCard}
              <Columns
                main={
                  <>
                    {asText ? (
                      <BasicDetails product={asText} />
                    ) : (
                      <Basics
                        key={`basics-${round}`}
                        isNew={baseline.id === null}
                        savedSlug={baseline.form.slug}
                        categories={categories}
                        disabled={busy}
                        onRunning={(change) => setRunning((count) => count + change)}
                      />
                    )}
                    <Variants
                      product={product}
                      isPublished={state === "published"}
                      isSaved={(key) => key in baseline.variants}
                    />
                    {asText ? <SpecDetails product={asText} /> : <Specs />}
                  </>
                }
                side={
                  asText ? (
                    <>
                      <VisibilityDetails product={asText}>
                        <FormChecklist missing={problem?.missing ?? []} />
                      </VisibilityDetails>
                      <PhotoDetails product={asText} />
                      <TaxDetails product={asText} />
                    </>
                  ) : (
                    <>
                      <Visibility
                        product={product}
                        state={state}
                        missing={problem?.missing ?? []}
                        isDirty={isDirty}
                        onPublish={() => void submit(true)()}
                        onUnpublish={() => ask("unpublish")}
                        onArchive={() => ask("archive")}
                      />
                      <Photos
                        key={`photos-${round}`}
                        disabled={busy}
                        onRunning={(change) => setRunning((count) => count + change)}
                      />
                      <Tax rates={gstRates} />
                    </>
                  )
                }
              />
            </fieldset>
            {(isDirty || running > 0) && (
              <StickySaveBar
                saveLabel={state === "published" ? "Save changes" : "Save draft"}
                saving={busy}
                onDiscard={() => {
                  reset(baseline.form);
                  setRound(round + 1);
                  setProblem(undefined);
                  keepFocus();
                }}
              />
            )}
          </form>
        </FormProvider>
      )}
      {question}
    </>
  );
}
