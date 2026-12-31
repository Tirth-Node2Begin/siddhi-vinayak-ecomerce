"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { toast } from "@/components/ui/toaster";
import { ApiError, toastError } from "@/lib/api-client";
import { deleteCategory, type Subcategory } from "@/lib/crm-api";
import { qk, refreshCatalogue } from "@/lib/query-keys";
import type { Blocking } from "./tree";

const some = (count: number, one: string, many: string) =>
  `${count.toLocaleString("en-IN")} ${count === 1 ? one : many}`;

type Props = {
  category: Subcategory;
  /** What the list says is in it */
  known: Blocking;
  onClose: () => void;
};

/** Asks before it deletes. A category that is in use gets an explanation with links instead. */
export function DeleteCategory({ category, known, onClose }: Props) {
  const { id, name } = category;
  const queryClient = useQueryClient();
  const [refused, setRefused] = useState<Blocking>();
  // a second click can come before the button shows that it is busy
  const sent = useRef(false);
  const remove = useMutation({
    mutationFn: async () => {
      let words = "deleted";
      try {
        await deleteCategory(id);
      } catch (error) {
        if (!(error instanceof ApiError && error.code === "NOT_FOUND")) throw error;
        words = "was already deleted";
      }
      await refreshCatalogue(queryClient);
      toast.success(`${name} ${words}.`);
      onClose();
    },
    onError: (error) => {
      sent.current = false;
      if (error instanceof ApiError && error.blocking) {
        setRefused(error.blocking);
        void refreshCatalogue(queryClient); // the list had other counts
        return;
      }
      toastError(error);
      if (error instanceof ApiError && error.code === "FORBIDDEN") {
        void queryClient.invalidateQueries({ queryKey: qk.crm.me() });
      }
    },
  });

  const blocking = refused ?? known;
  const { products, archivedProducts, children } = blocking;
  const href = `/crm/products/?category=${id}`;
  const links = [
    { count: children, words: ["subcategory", "subcategories"], href: `/crm/categories/?parent=${id}` },
    { count: products, words: ["product", "products"], href },
    { count: archivedProducts, words: ["archived product", "archived products"], href: `${href}&state=archived` },
  ].filter(({ count }) => count > 0);

  if (refused || links.length > 0) {
    return (
      <Dialog
        open
        onOpenChange={onClose}
        title={`${name} can't be deleted yet`}
        description="It is still in use. Move its products to another category, and move or delete its subcategories. Archived products count too."
        footer={<Button onClick={onClose}>Close</Button>}
      >
        <ul className="flex flex-col items-start gap-2">
          {links.map((link) => (
            <li key={link.href}>
              <Link href={link.href} onClick={onClose} className={buttonClass()}>
                Show {some(link.count, link.words[0], link.words[1])}
              </Link>
            </li>
          ))}
        </ul>
        {children > 0 && products + archivedProducts > 0 && (
          <p className="mt-3 text-sm text-text-secondary">
            These products are directly in {name}. The list shows those of its subcategories too.
          </p>
        )}
      </Dialog>
    );
  }
  return (
    <ConfirmDialog
      open
      onOpenChange={() => !remove.isPending && onClose()}
      title={`Delete ${name}?`}
      description="It has no products and no subcategories. Links to its page on the website stop working. This can't be undone."
      confirmLabel="Delete category"
      danger
      loading={remove.isPending}
      onConfirm={() => {
        if (sent.current) return;
        sent.current = true;
        remove.mutate();
      }}
    />
  );
}
