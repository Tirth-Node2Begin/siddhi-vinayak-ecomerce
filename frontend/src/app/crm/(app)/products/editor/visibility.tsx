"use client";

import { KeyValueList } from "@/components/crm/key-value-list";
import { ProductStateBadge } from "@/components/crm/product-state-badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Tooltip } from "@/components/ui/tooltip";
import type { ProductDetail, ProductState } from "@/lib/crm-api";
import { FormChecklist } from "./checklist";
import { historyRows } from "./details";
import { Section } from "./parts";

type Props = {
  product: ProductDetail | null;
  /** null before the first save */
  state: ProductState | null;
  /** What only the server found missing, in its own words: "prices:TSL-70-57" */
  missing: string[];
  isDirty: boolean;
  onPublish: () => void;
  onUnpublish: () => void;
  onArchive: () => void;
};

export function Visibility({ product, state, missing, isDirty, onPublish, onUnpublish, onArchive }: Props) {
  const isPublished = state === "published";

  return (
    <Section id="visibility" title="Visibility">
      <div className="flex flex-wrap items-center gap-3">
        {state ? <ProductStateBadge state={state} /> : <span className="font-semibold">Not saved yet</span>}
        <span>{isPublished ? "Everyone can see it." : "Only staff can see it."}</span>
      </div>
      <Switch
        checked={isPublished}
        onCheckedChange={(on) => (on ? onPublish() : onUnpublish())}
        description={isPublished ? undefined : "Saves your changes first."}
      >
        Show on website
      </Switch>
      <FormChecklist missing={missing} />
      {product && (
        <>
          <KeyValueList rows={historyRows(product)} />
          <Tooltip label={isDirty ? "Save or discard your changes first." : ""}>
            <Button className="self-start" aria-disabled={isDirty} onClick={onArchive}>
              Archive product
            </Button>
          </Tooltip>
        </>
      )}
    </Section>
  );
}
