"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { KeyValueList } from "@/components/crm/key-value-list";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { PhoneLink } from "@/components/crm/phone-link";
import { StatusBadge } from "@/components/crm/status-badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { EmptyState, LoadError } from "@/components/ui/empty-state";
import { Field } from "@/components/ui/field";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toaster";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getEnquiry, updateEnquiry, type EnquiryDetail } from "@/lib/crm-api";
import { formatDateTime, formatQuantity } from "@/lib/format";
import { qk } from "@/lib/query-keys";
import { ENQUIRY_KINDS, ENQUIRY_STATUSES, type EnquiryStatus } from "@/shared/constants";
import { lastEnquiryList } from "../last-list";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const NOBODY = "nobody"; // Select has no empty value

const back = () => ({ href: lastEnquiryList(), label: "Enquiries" });

export function EnquirySkeleton() {
  return (
    <>
      <PageHeader back={back()} title="Enquiry" badge={<Skeleton className="h-6 w-20" />} />
      <div aria-busy className="grid items-start gap-4 lg:grid-cols-3">
        <Card className="h-80 lg:order-last">
          <Skeleton className="h-5 w-24" />
        </Card>
        <Card className="h-96 lg:col-span-2">
          <Skeleton className="h-5 w-24" />
        </Card>
      </div>
    </>
  );
}

function ContactCard({ enquiry: { mobile, email } }: { enquiry: EnquiryDetail }) {
  return (
    <Card>
      <CardTitle className="mb-4">Contact</CardTitle>
      <KeyValueList
        rows={[
          ["Phone", <PhoneLink key="phone" number={mobile} />],
          [
            "Email",
            email && (
              // the same room for the finger as PhoneLink
              <a
                href={`mailto:${email}`}
                className="-mx-2 -my-2 inline-flex min-h-9 items-center gap-1.5 rounded-field px-2 transition hover:bg-bg-muted pointer-coarse:-my-3 pointer-coarse:min-h-11"
              >
                <Mail aria-hidden className="size-3.5 shrink-0 text-text-secondary" />
                <span className="min-w-0 wrap-anywhere">{email}</span>
              </a>
            ),
          ],
        ]}
      />
    </Card>
  );
}

function ProductCard({ enquiry }: { enquiry: EnquiryDetail }) {
  const { can } = usePermissions();
  const { productId, productName, variantLabel, sku, quantity, unit } = enquiry;
  if (!productName) return null;
  return (
    <Card>
      <CardTitle className="mb-4">Product</CardTitle>
      <KeyValueList
        rows={[
          ["Name", productName],
          ["Variant", variantLabel],
          ["SKU", sku && <span className="font-mono">{sku}</span>],
          ["Quantity", quantity && (unit ? formatQuantity(quantity, unit) : quantity)],
        ]}
      />
      {productId && can("catalog.view") && (
        <Link href={`/crm/products/view/?id=${productId}`} className={`${buttonClass()} mt-4 w-full`}>
          Open product
        </Link>
      )}
    </Card>
  );
}

function HistoryCard({ events }: Pick<EnquiryDetail, "events">) {
  return (
    <Card>
      <CardTitle className="mb-4">History</CardTitle>
      {events.length === 0 ? (
        <p className="text-sm text-text-secondary">Nobody has worked on it yet.</p>
      ) : (
        <ol className="flex flex-col gap-4 text-sm">
          {events.toReversed().map(({ id, toStatus, note, staffName, createdAt }) => (
            <li key={id} className="not-first:border-t not-first:border-border not-first:pt-4">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-semibold">{staffName}</span>
                {toStatus && <StatusBadge status={toStatus} />}
                <span className="text-text-secondary tabular-nums">{formatDateTime(createdAt)}</span>
              </p>
              {note && <p className="mt-1 wrap-anywhere whitespace-pre-line">{note}</p>}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

function WorkCard({ enquiry }: { enquiry: EnquiryDetail }) {
  const client = useQueryClient();
  // only what this person changed; the rest follows the server
  const [status, setStatus] = useState<EnquiryStatus>();
  const [assignedToId, setAssignedToId] = useState<string | null>();
  const [note, setNote] = useState("");
  const save = useMutation({
    mutationFn: () =>
      updateEnquiry(enquiry.id, {
        updatedAt: enquiry.updatedAt,
        ...(status !== undefined && { status }),
        ...(assignedToId !== undefined && { assignedToId }),
        ...(note.trim() && { note: note.trim() }),
      }),
    onSuccess: async () => {
      await Promise.all(
        [qk.crm.enquiry(enquiry.id), qk.crm.enquiries(), qk.crm.activity()].map((queryKey) =>
          client.invalidateQueries({ queryKey }),
        ),
      );
      setStatus(undefined);
      setAssignedToId(undefined);
      setNote("");
      toast.success("Enquiry saved.");
    },
  });
  const isStale = save.error instanceof ApiError && save.error.code === "VERSION_CONFLICT";
  const chosen = assignedToId === undefined ? enquiry.assignedToId : assignedToId;
  const people = enquiry.staff.map(({ id, name }) => ({ value: id, label: name }));
  // someone who has left since keeps what they had
  if (enquiry.assignedToId && !people.some(({ value }) => value === enquiry.assignedToId)) {
    people.push({ value: enquiry.assignedToId, label: `${enquiry.assignedTo} (deactivated)` });
  }
  const isChanged =
    (status ?? enquiry.status) !== enquiry.status || chosen !== enquiry.assignedToId || note.trim() !== "";

  function submit(event: FormEvent) {
    event.preventDefault();
    if (isChanged && !save.isPending) save.mutate();
  }

  return (
    <Card>
      <CardTitle className="mb-4">Follow up</CardTitle>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="Status">
          {(attributes) => (
            <Select
              {...attributes}
              value={status ?? enquiry.status}
              onValueChange={(value) => setStatus(value as EnquiryStatus)}
              options={Object.entries(ENQUIRY_STATUSES).map(([value, { label }]) => ({ value, label }))}
            />
          )}
        </Field>
        <Field label="Given to">
          {(attributes) => (
            <Select
              {...attributes}
              value={chosen ?? NOBODY}
              onValueChange={(value) => setAssignedToId(value === NOBODY ? null : value)}
              options={[{ value: NOBODY, label: "Nobody yet" }, ...people]}
            />
          )}
        </Field>
        <Field label="Note" hint="Only staff see it.">
          {(attributes) => (
            <Textarea {...attributes} value={note} maxLength={1000} onChange={(event) => setNote(event.target.value)} />
          )}
        </Field>
        {save.isError && (
          <div role="alert" className="text-sm text-danger">
            <p>{save.error instanceof ApiError ? save.error.message : "Couldn't save. Please try again."}</p>
            {isStale && (
              <Button
                size="sm"
                className="mt-2"
                onClick={() => {
                  save.reset();
                  void client.invalidateQueries({ queryKey: qk.crm.enquiry(enquiry.id) });
                }}
              >
                Load the latest
              </Button>
            )}
          </div>
        )}
        <Button type="submit" variant="crm-action" disabled={!isChanged} loading={save.isPending}>
          Save
        </Button>
      </form>
    </Card>
  );
}

function Enquiry({ enquiry }: { enquiry: EnquiryDetail }) {
  const { can } = usePermissions();
  return (
    <>
      <PageHeader
        back={back()}
        title={enquiry.name}
        badge={<StatusBadge status={enquiry.status} />}
        note={`${ENQUIRY_KINDS[enquiry.kind]} ${enquiry.enquiryNumber}, received ${formatDateTime(enquiry.createdAt)}`}
      />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        {/* first on phones, where a call needs the number at once */}
        <div className="flex min-w-0 flex-col gap-4 lg:order-last">
          <ContactCard enquiry={enquiry} />
          {can("enquiries.manage") && <WorkCard enquiry={enquiry} />}
        </div>
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <Card>
            <CardTitle className="mb-4">Message</CardTitle>
            <p className="wrap-anywhere whitespace-pre-line">{enquiry.message}</p>
          </Card>
          <ProductCard enquiry={enquiry} />
          <HistoryCard events={enquiry.events} />
        </div>
      </div>
    </>
  );
}

export function EnquiryView() {
  const id = useSearchParams().get("id") ?? "";
  const { data: me } = useMe();
  const { can } = usePermissions();
  const valid = UUID.test(id);
  const {
    data: enquiry,
    error,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: qk.crm.enquiry(id),
    queryFn: () => getEnquiry(id),
    enabled: !!me && valid && can("enquiries.view"),
  });
  const refused = !can("enquiries.view") || (error instanceof ApiError && error.code === "FORBIDDEN");

  const name = (!refused && enquiry?.enquiryNumber) || "Enquiry";
  useEffect(() => {
    document.title = `${name} | Siddhi Vinayak CRM`;
  }, [name]);

  if (!me) return <EnquirySkeleton />;
  if (refused) return <NotAllowed title="Enquiry" />;
  if (enquiry) return <Enquiry key={enquiry.id} enquiry={enquiry} />;
  if (valid && enquiry === undefined && !isError) return <EnquirySkeleton />;
  return (
    <>
      <PageHeader back={back()} title="Enquiry" />
      <Card>
        {valid && isError ? (
          <LoadError
            title="Couldn't load this enquiry."
            reference={error instanceof ApiError ? error.requestId : undefined}
            onRetry={refetch}
            retrying={isFetching}
          />
        ) : (
          <EmptyState
            title={valid ? "This enquiry doesn't exist." : "This link doesn't lead to an enquiry."}
            description={valid ? "The address may be wrong." : "Part of it may be missing."}
            action={
              <Link href="/crm/enquiries/" className={buttonClass()}>
                All enquiries
              </Link>
            }
          />
        )}
      </Card>
    </>
  );
}
