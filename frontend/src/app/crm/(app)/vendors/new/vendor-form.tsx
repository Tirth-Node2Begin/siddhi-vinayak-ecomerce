"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { useIdempotencyKey } from "@/components/crm/form-dialog";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { StickySaveBar } from "@/components/crm/sticky-save-bar";
import { vendorFormOf, VendorInputs } from "@/components/crm/vendor-inputs";
import { toast } from "@/components/ui/toaster";
import { usePermissions } from "@/hooks/use-permissions";
import { ApiError, toastError } from "@/lib/api-client";
import { createVendor, type VendorFields } from "@/lib/crm-api";
import { qk, refreshVendors } from "@/lib/query-keys";
import { vendorSchema, type VendorForm as Values } from "@/shared/schemas/vendor";
import { lastVendorList } from "../last-list";

export function VendorForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { can } = usePermissions();
  const keyFor = useIdempotencyKey();
  const methods = useForm<Values, unknown, VendorFields>({
    resolver: zodResolver(vendorSchema),
    mode: "onTouched",
    defaultValues: vendorFormOf(),
  });
  const { setError } = methods;
  const save = useMutation({
    mutationFn: (fields: VendorFields) => createVendor(fields, keyFor(fields)),
    onSuccess: async ({ id }, { name }) => {
      await refreshVendors(queryClient);
      toast.success(`${name} added.`);
      router.replace(`/crm/vendors/view/?id=${id}`); // Back leads to the list, not to a form that was sent
    },
  });

  // not in onError: the fields are still locked there, and a locked one can't get the focus
  const { error } = save;
  useEffect(() => {
    if (!error) return;
    if (error instanceof ApiError && error.code === "FORBIDDEN") {
      void queryClient.invalidateQueries({ queryKey: qk.crm.me() });
    }
    const wrong = Object.entries((error instanceof ApiError && error.fields) || {});
    wrong.forEach(([field, message], index) =>
      setError(field as keyof Values, { message }, { shouldFocus: index === 0 }),
    );
    if (wrong.length === 0) toastError(error);
  }, [error, setError, queryClient]);

  if (!can("purchases.manage")) return <NotAllowed title="Add vendor" />;

  // until the new page is there, nobody can change what was sent
  const busy = save.isPending || save.isSuccess;
  return (
    <>
      <PageHeader
        back={{ href: lastVendorList(), label: "Vendors" }}
        title="Add vendor"
        note="Only the name is needed. The rest can wait."
      />
      <FormProvider {...methods}>
        <form noValidate onSubmit={methods.handleSubmit((fields) => save.mutate(fields))} className="max-w-180">
          <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4 pb-4">
            <VendorInputs cards />
          </fieldset>
          {methods.formState.isDirty && (
            <StickySaveBar saveLabel="Save vendor" saving={busy} onDiscard={() => methods.reset()} />
          )}
        </form>
      </FormProvider>
    </>
  );
}
