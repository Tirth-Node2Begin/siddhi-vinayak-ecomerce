import { Badge } from "@/components/ui/badge";
import type { ProductState } from "@/lib/crm-api";

export const PRODUCT_STATES = {
  draft: { label: "Draft", tone: "neutral" },
  published: { label: "Published", tone: "success" },
  archived: { label: "Archived", tone: "neutral" },
} as const;

export function ProductStateBadge({ state }: { state: ProductState }) {
  const { label, tone } = PRODUCT_STATES[state];
  return <Badge tone={tone}>{label}</Badge>;
}
