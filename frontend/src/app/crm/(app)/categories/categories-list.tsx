"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { FolderTree, Plus } from "lucide-react";
import {
  createParser,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryStates,
  type inferParserType,
} from "nuqs";
import { useEffect, useState } from "react";
import { FilterBar, type Filter } from "@/components/crm/filter-bar";
import { NotAllowed } from "@/components/crm/not-allowed";
import { PageHeader } from "@/components/crm/page-header";
import { Pagination } from "@/components/crm/pagination";
import { Button } from "@/components/ui/button";
import { EmptyState, StackedEmptyState } from "@/components/ui/empty-state";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { ApiError } from "@/lib/api-client";
import { getCategories, type Category, type Subcategory } from "@/lib/crm-api";
import { qk, refreshCatalogue } from "@/lib/query-keys";
import { CategoriesTable } from "./categories-table";
import { CategoryForm } from "./category-form";
import { DeleteCategory } from "./delete-category";
import { blockingOf, countMatches, findFamilies, toRows } from "./tree";

const PAGE_SIZE = 25;

// a mistyped address shows the whole list instead of nothing
const parseAsId = createParser({
  parse: (text) => (/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(text) ? text.toLowerCase() : null),
  serialize: String,
});

const ADDRESS = {
  q: parseAsString.withDefault(""),
  level: parseAsStringLiteral(["top", "sub"]),
  parent: parseAsId,
  status: parseAsStringLiteral(["active", "inactive"]),
  page: parseAsInteger.withDefault(1),
};
type Query = inferParserType<typeof ADDRESS>;

const NO_FILTERS = { level: null, parent: null, status: null, page: null };

function filtersFor(categories: Category[] | undefined, parent: string | null, failed: boolean): Filter[] {
  const parents = (categories ?? []).map(({ id, name }) => ({ value: id, label: name }));
  if (parent && !parents.some(({ value }) => value === parent)) {
    parents.push({ value: parent, label: categories || failed ? "Unknown" : "Loading…" });
  }
  return [
    {
      kind: "one",
      key: "level",
      label: "Level",
      all: "All levels",
      options: [
        { value: "top", label: "Top level" },
        { value: "sub", label: "Subcategories" },
      ],
    },
    { kind: "one", key: "parent", label: "Parent", all: "All parents", options: parents },
    {
      kind: "one",
      key: "status",
      label: "Status",
      all: "All statuses",
      options: [
        { value: "active", label: "Active" },
        { value: "inactive", label: "Inactive" },
      ],
    },
  ];
}

const find = (categories: Category[], id: string) =>
  categories
    .flatMap((root): (Category | Subcategory)[] => [root, ...root.children])
    .find((category) => category.id === id);

type OpenDialog =
  | { kind: "add"; parentId?: string }
  | { kind: "edit"; category: Subcategory }
  | { kind: "delete"; category: Subcategory };

export function CategoriesList() {
  const queryClient = useQueryClient();
  const { data: me } = useMe();
  const { can } = usePermissions();
  const [address, setAddress] = useQueryStates(ADDRESS);
  const page = Math.max(1, address.page); // someone may type 0
  const { data, error, isError, isFetching, refetch } = useQuery({
    queryKey: qk.crm.categories(),
    queryFn: getCategories,
    enabled: !!me && can("catalog.view"),
  });
  const [dialog, setDialog] = useState<OpenDialog>();
  const close = () => setDialog(undefined);

  // the row whose menu opened the dialog can be gone by now, and the focus with it
  useEffect(() => {
    if (!dialog) return;
    return () => {
      setTimeout(() => {
        if (document.activeElement === document.body) document.querySelector("h1")?.focus();
      });
    };
  }, [dialog]);

  // Parents that someone closed. A search or filter starts with all of them open and has its own.
  const [closed, setClosed] = useState<string[]>([]);
  const { q, level, parent, status } = address;
  const closedKey = (id: string) => JSON.stringify([q, level, parent, status, id]);
  const toggle = (id: string) =>
    setClosed((keys) =>
      keys.includes(closedKey(id)) ? keys.filter((key) => key !== closedKey(id)) : [...keys, closedKey(id)],
    );

  if (!can("catalog.view")) return <NotAllowed title="Categories" />;

  // shortcut: searches and pages the whole tree in the browser, fine for hundreds, ask the API when there are thousands
  const families = data && findFamilies(data, address);
  const rows = families && toRows(families, page, PAGE_SIZE, (id) => closed.includes(closedKey(id)));
  const total = families && countMatches(families);
  const filtered = !!(q || level || parent || status);
  const none = !isError && data?.length === 0 && !filtered;

  const change = (next: Partial<Query>) => setAddress({ page: null, ...next }, { history: "push" });
  const canEdit = !!me && can("catalog.edit");
  const add = canEdit && (
    // the form needs the list for its parents
    <Button variant="crm-action" aria-disabled={!data} onClick={() => setDialog({ kind: "add" })}>
      <Plus aria-hidden className="size-4" />
      Add category
    </Button>
  );

  /** Someone else changed or deleted it: the form starts again with what is there now. */
  async function reopen(id: string) {
    const [, latest] = await Promise.all([
      refreshCatalogue(queryClient),
      // joins that request, and unlike the refresh it says when it fails
      queryClient.fetchQuery({ queryKey: qk.crm.categories(), queryFn: getCategories, staleTime: 0 }),
    ]);
    const category = find(latest, id);
    setDialog(category && { kind: "edit", category });
  }

  return (
    <>
      <PageHeader
        title="Categories"
        badge={
          total !== undefined && <span className="text-2xl text-text-secondary">{total.toLocaleString("en-IN")}</span>
        }
        toolbar={
          <FilterBar
            filters={filtersFor(data, parent, isError)}
            value={address}
            onChange={change}
            onClearSearch={() => change({ q: "" })}
            onClear={() => setAddress(NO_FILTERS, { history: "push" })}
            total={total}
            settled={!!data && !isError}
            noun={["category", "categories"]}
            action={!none && add}
          />
        }
      />
      <CategoriesTable
        rows={rows}
        onToggle={toggle}
        actions={
          canEdit
            ? {
                onEdit: (category) => setDialog({ kind: "edit", category }),
                onAddTo: ({ id }) => setDialog({ kind: "add", parentId: id }),
                onDelete: (category) => setDialog({ kind: "delete", category }),
              }
            : undefined
        }
        error={
          isError
            ? {
                title: "Couldn't load the categories.",
                reference: error instanceof ApiError ? error.requestId : undefined,
                onRetry: refetch,
                retrying: isFetching,
              }
            : undefined
        }
        empty={
          families?.length ? (
            <EmptyState
              title="This page is empty now."
              action={<Button onClick={() => change({})}>Go to page 1</Button>}
            />
          ) : filtered ? (
            <EmptyState
              title="No categories match this search or filter."
              action={
                <Button onClick={() => setAddress({ ...NO_FILTERS, q: null }, { history: "push" })}>
                  Clear search and filters
                </Button>
              }
            />
          ) : add ? (
            <EmptyState
              icon={FolderTree}
              title="No categories yet."
              description="Add the first one, such as Lighting. Every product needs a category."
              action={add}
            />
          ) : (
            <StackedEmptyState
              icon={FolderTree}
              title="No categories yet."
              description="They appear here as soon as someone adds one."
            />
          )
        }
      />
      {families && !isError && (
        <>
          <Pagination
            page={page}
            pageSize={PAGE_SIZE}
            total={families.length}
            onPage={(next) => {
              change({ page: next });
              scrollTo({ top: 0 });
            }}
          />
          {!!rows?.length && (
            <p className="mt-1 text-xs text-text-secondary">
              Top-level categories are counted here. Their subcategories stay on the same page.
            </p>
          )}
        </>
      )}
      {data && dialog?.kind === "add" && (
        <CategoryForm categories={data} parentId={dialog.parentId} onClose={close} onReload={async () => close()} />
      )}
      {data && dialog?.kind === "edit" && (
        <CategoryForm
          key={`${dialog.category.id} ${dialog.category.updatedAt}`}
          categories={data}
          category={dialog.category}
          onClose={close}
          onReload={() => reopen(dialog.category.id)}
        />
      )}
      {dialog?.kind === "delete" && (
        <DeleteCategory
          category={dialog.category}
          known={blockingOf(find(data ?? [], dialog.category.id) ?? dialog.category)}
          onClose={close}
        />
      )}
    </>
  );
}
