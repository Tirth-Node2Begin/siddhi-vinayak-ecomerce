import { Badge } from "@/components/ui/badge";
import {
  ACCOUNT_STATUSES,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  RETAILER_STATUSES,
  type AccountStatus,
  type OrderStatus,
  type PaymentStatus,
  type RetailerStatus,
} from "@/shared/constants";

const STATUSES = { ...ORDER_STATUSES, ...PAYMENT_STATUSES, ...RETAILER_STATUSES, ...ACCOUNT_STATUSES };

/** Any status, in the words and colour of docs/color-theme.md §4. */
export function StatusBadge({ status }: { status: OrderStatus | PaymentStatus | RetailerStatus | AccountStatus }) {
  const { label, tone } = STATUSES[status];
  return <Badge tone={tone}>{label}</Badge>;
}

/** Of a category or brand */
export const ActiveBadge = ({ active }: { active: boolean }) => (
  <Badge tone={active ? "success" : "neutral"}>{active ? "Active" : "Inactive"}</Badge>
);
