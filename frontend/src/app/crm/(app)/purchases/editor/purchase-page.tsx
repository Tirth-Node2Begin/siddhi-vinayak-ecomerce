"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState, LoadError } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getPurchase } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { lastPurchaseList } from "../last-list";
import { PurchaseEditor } from "./purchase-editor";
import { PurchaseSkeleton } from "./purchase-skeleton";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/**
 * Adding, editing and viewing are one page. After the first save the address becomes that of the purchase while the
 * page stays, so a receipt that fails after it still finds everything in place (PurchaseEditor).
 */
export function PurchasePage({ create = false }: { create?: boolean }) {
  const id = useSearchParams().get("id");
  const [shown, setShown] = useState({ id, isNew: create && id === null, round: 0 });
  if (shown.id !== id) {
    // "Add purchase" while a new one is still open here starts an empty one
    const again = create && id === null;
    setShown({ id, isNew: shown.isNew || again, round: again ? shown.round + 1 : shown.round });
  }
  const { isNew } = shown;

  const { data: me } = useMe();
  const { can } = usePermissions();
  const valid = id !== null && UUID.test(id);
  const {
    data: purchase,
    error,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: qk.crm.purchase(id ?? ""),
    queryFn: () => getPurchase(id!),
    enabled: !!me && valid && can("purchases.view"),
  });

  const title = isNew ? "Add purchase" : "Purchase";
  if (!me) return <PurchaseSkeleton title={title} />;
  if (!can("purchases.view") || (isNew && !can("purchases.manage"))) return <NotAllowed title={title} />;
  if (isNew) return <PurchaseEditor key={`new-${shown.round}`} purchase={purchase ?? null} />;
  if (purchase) return <PurchaseEditor key={id} purchase={purchase} />;
  if (valid && purchase === undefined && !isError) return <PurchaseSkeleton title={title} />;
  return (
    <>
      <PageHeader back={{ href: lastPurchaseList(), label: "Purchases" }} title={title} />
      <Card>
        {valid && isError ? (
          <LoadError
            title="Couldn't load this purchase."
            reference={error instanceof ApiError ? error.requestId : undefined}
            onRetry={refetch}
            retrying={isFetching}
          />
        ) : (
          <EmptyState
            title={valid ? "This purchase doesn't exist." : "This address isn't complete."}
            description={valid ? "The address may be wrong." : "Open the purchase from the list."}
            action={
              <Link href="/crm/purchases/" className={buttonClass()}>
                All purchases
              </Link>
            }
          />
        )}
      </Card>
    </>
  );
}
