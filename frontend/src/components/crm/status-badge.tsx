import { Badge } from "@/components/ui/badge";
import {
  ACCOUNT_STATUSES,
  ENQUIRY_STATUSES,
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  PURCHASE_STATUSES,
  RETAILER_STATUSES,
  STAFF_STATES,
  STOCK_STATUSES,
  type AccountStatus,
  type EnquiryStatus,
  type OrderStatus,
  type PaymentStatus,
  type PurchaseStatus,
  type RetailerStatus,
  type StaffState,
  type StockStatus,
} from "@/shared/constants";

const STATUSES = {
  ...ORDER_STATUSES,
  ...PAYMENT_STATUSES,
  ...RETAILER_STATUSES,
  ...ACCOUNT_STATUSES,
  ...STAFF_STATES,
  ...STOCK_STATUSES,
  ...ENQUIRY_STATUSES,
  ...PURCHASE_STATUSES, // its CANCELLED is the same as that of an order
};

type Status =
  | OrderStatus
  | PaymentStatus
  | RetailerStatus
  | AccountStatus
  | StaffState
  | StockStatus
  | EnquiryStatus
  | PurchaseStatus;

/** Any status, in the words and colour of docs/color-theme.md §4. */
export function StatusBadge({ status }: { status: Status }) {
  const { label, tone } = STATUSES[status];
  return <Badge tone={tone}>{label}</Badge>;
}

/** Of a category or vendor */
export const ActiveBadge = ({ active }: { active: boolean }) => (
  <Badge tone={active ? "success" : "neutral"}>{active ? "Active" : "Inactive"}</Badge>
);
