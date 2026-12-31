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
import { getBrands, getCategories, getGstRates, getProduct } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { lastProductList } from "../last-list";
import { EditorSkeleton } from "./editor-skeleton";
import { ProductEditor } from "./product-editor";

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

/**
 * Adding, viewing and editing are one page. After the first save the address becomes that of the product while the
 * page stays, so what isn't saved yet stays too (ProductEditor).
 */
export function ProductPage({ create = false }: { create?: boolean }) {
  const id = useSearchParams().get("id");
  const [shown, setShown] = useState({ id, isNew: create && id === null, round: 0 });
  if (shown.id !== id) {
    // "Add product" while a new one is still open here starts an empty one
    const again = create && id === null;
    setShown({ id, isNew: shown.isNew || again, round: again ? shown.round + 1 : shown.round });
  }
  const { isNew } = shown;

  const { data: me } = useMe();
  const { can } = usePermissions();
  const canEdit = can("catalog.edit");
  const valid = id !== null && UUID.test(id);
  const product = useQuery({
    queryKey: qk.crm.product(id ?? ""),
    queryFn: () => getProduct(id!),
    enabled: !!me && valid && can("catalog.view"),
  });
  const lists = { enabled: !!me && canEdit };
  const brands = useQuery({ queryKey: qk.crm.brands(), queryFn: getBrands, ...lists });
  const categories = useQuery({ queryKey: qk.crm.categories(), queryFn: getCategories, ...lists });
  const gstRates = useQuery({ queryKey: qk.crm.gstRates(), queryFn: getGstRates, ...lists });

  const title = isNew ? "Add product" : "Product";
  if (!me) return <EditorSkeleton title={title} />;
  if (!can("catalog.view") || (isNew && !canEdit)) return <NotAllowed title={title} />;

  const back = { href: lastProductList(), label: "Products" };
  if (!isNew && (!valid || product.data === null)) {
    return (
      <>
        <PageHeader back={back} title={title} />
        <Card>
          <EmptyState
            title="This product doesn't exist."
            description="The address may be wrong."
            action={
              <Link href="/crm/products/" className={buttonClass()}>
                All products
              </Link>
            }
          />
        </Card>
      </>
    );
  }

  const needed = [...(isNew ? [] : [product]), ...(canEdit ? [brands, categories, gstRates] : [])];
  const missing = needed.filter((query) => query.data === undefined);
  const failed = missing.filter((query) => query.isError);
  if (failed.length > 0) {
    const { error } = failed[0];
    return (
      <>
        <PageHeader back={back} title={title} />
        <Card>
          <LoadError
            title="Couldn't load this product."
            reference={error instanceof ApiError ? error.requestId : undefined}
            onRetry={() => failed.forEach((query) => void query.refetch())}
            retrying={failed.some((query) => query.isFetching)}
          />
        </Card>
      </>
    );
  }
  if (missing.length > 0) return <EditorSkeleton title={title} />;

  return (
    <ProductEditor
      key={isNew ? `new-${shown.round}` : id}
      product={product.data ?? null}
      brands={brands.data ?? []}
      categories={categories.data ?? []}
      gstRates={gstRates.data ?? []}
    />
  );
}
