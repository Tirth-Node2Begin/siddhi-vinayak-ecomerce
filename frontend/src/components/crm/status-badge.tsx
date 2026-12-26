import { Badge } from "@/components/ui/badge";
import { ORDER_STATUSES, PAYMENT_STATUSES, type OrderStatus, type PaymentStatus } from "@/shared/constants";

const STATUSES = { ...ORDER_STATUSES, ...PAYMENT_STATUSES };

/** The status of an order or of its payment, in the words and colour of docs/color-theme.md §4. */
export function StatusBadge({ status }: { status: OrderStatus | PaymentStatus }) {
  const { label, tone } = STATUSES[status];
  return <Badge tone={tone}>{label}</Badge>;
}
