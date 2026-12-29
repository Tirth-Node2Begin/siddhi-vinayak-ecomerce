import { ChevronRight, Ellipsis, FolderPlus, ImageIcon, Pencil, Trash2 } from "lucide-react";
import type { ComponentProps } from "react";
import { DataTable, type Column } from "@/components/crm/data-table";
import { ProductCounts } from "@/components/crm/product-counts";
import { ActiveBadge } from "@/components/crm/status-badge";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem } from "@/components/ui/menu";
import { cn } from "@/lib/cn";
import type { Category, Subcategory } from "@/lib/crm-api";
import { isActive, type CategoryRow } from "./tree";

export type RowActions = {
  onEdit: (category: Subcategory) => void;
  onAddTo: (parent: Subcategory) => void;
  onDelete: (category: Subcategory) => void;
};

// as wide as the button that opens a family, so all pictures of a level stand below each other
const TOGGLE = "size-9 shrink-0 pointer-coarse:size-11";

const hasChildren = (category: Category | Subcategory) => "children" in category && category.children.length > 0;

const columnsFor = (onToggle?: (id: string) => void, actions?: RowActions): Column<CategoryRow>[] => [
  {
    key: "name",
    head: "Category",
    card: "1 left",
    className: "w-full whitespace-normal",
    cell: ({ category, parent, shown, context, open }) => (
      <span className={cn("flex items-center gap-2", parent && "md:pl-11")}>
        {shown > 0 ? (
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Subcategories of ${category.name}`}
            aria-expanded={open}
            onClick={() => onToggle?.(category.id)}
            className={cn(TOGGLE, "-ml-2")}
          >
            <ChevronRight aria-hidden className={cn("size-4 transition", open && "rotate-90")} />
          </Button>
        ) : (
          <span className={cn(TOGGLE, "-ml-2 max-md:hidden")} />
        )}
        {category.image ? (
          // eslint-disable-next-line @next/next/no-img-element -- a static export has no image optimizer
          <img
            src={category.image.url}
            alt=""
            width={40}
            height={40}
            loading="lazy"
            className="size-10 shrink-0 rounded-field bg-bg-selected object-cover"
          />
        ) : (
          <span className="flex size-10 shrink-0 items-center justify-center rounded-field bg-bg-selected text-text-muted">
            <ImageIcon aria-hidden className="size-5" />
          </span>
        )}
        <span className="ml-1 min-w-0 wrap-anywhere">
          <span className={cn("block", !context && "font-semibold")}>
            {parent && <span className="sr-only">{parent.name} › </span>}
            {category.name}
          </span>
          <span className="block font-mono text-xs text-text-secondary">{category.slug}</span>
          {context && <span className="block text-xs">Shown for its subcategories</span>}
        </span>
      </span>
    ),
  },
  {
    key: "sortOrder",
    head: "Order",
    right: true,
    card: "2 right",
    cell: ({ category }) => (
      <>
        {/* the column has no heading on phones */}
        <span className="md:hidden">Order </span>
        {category.sortOrder}
      </>
    ),
  },
  {
    key: "status",
    head: "Status",
    card: "2 left",
    className: "md:text-center",
    cell: ({ category, parent }) => (
      <>
        <ActiveBadge active={isActive(category, parent)} />
        {parent && !parent.isActive && (
          <span className="block text-xs text-text-secondary max-md:ml-2 max-md:inline">Parent inactive</span>
        )}
      </>
    ),
  },
  {
    key: "products",
    head: "Products",
    card: "3 left",
    className: "tabular-nums",
    cell: ({ category }) => (
      <>
        <ProductCounts entry={category} filter="category" />
        {hasChildren(category) && category.productCount + category.archivedCount > 0 && (
          <span className="block text-xs text-text-secondary">Includes its subcategories</span>
        )}
      </>
    ),
  },
  ...(actions
    ? [
        {
          key: "actions",
          head: "Actions",
          right: true,
          card: "1 right" as const,
          cell: ({ category }: CategoryRow) => (
            <Menu
              trigger={
                <Button variant="ghost" size="icon" aria-label={`Actions for ${category.name}`}>
                  <Ellipsis aria-hidden className="size-5" />
                </Button>
              }
            >
              <MenuItem onSelect={() => actions.onEdit(category)}>
                <Pencil aria-hidden className="size-4" />
                Edit
              </MenuItem>
              {/* the server takes nothing new below an inactive category */}
              {!category.parentId && category.isActive && (
                <MenuItem onSelect={() => actions.onAddTo(category)}>
                  <FolderPlus aria-hidden className="size-4" />
                  Add subcategory
                </MenuItem>
              )}
              <MenuItem danger onSelect={() => actions.onDelete(category)}>
                <Trash2 aria-hidden className="size-4" />
                Delete
              </MenuItem>
            </Menu>
          ),
        },
      ]
    : []),
];

type Props = Pick<ComponentProps<typeof DataTable<CategoryRow>>, "rows" | "error" | "empty"> & {
  onToggle?: (id: string) => void;
  /** Left out for who may only look */
  actions?: RowActions;
};

export function CategoriesTable({ onToggle, actions, ...props }: Props) {
  return (
    <DataTable
      {...props}
      label="Categories"
      columns={columnsFor(onToggle, actions)}
      rowClassName={({ parent, context }) => cn(parent && "max-md:ml-6", context && "text-text-secondary")}
    />
  );
}
