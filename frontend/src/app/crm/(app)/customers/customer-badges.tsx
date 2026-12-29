import { StatusBadge } from "@/components/crm/status-badge";
import { Badge } from "@/components/ui/badge";
import { ACCOUNT_STATUSES, BUYER_TYPES, type BuyerType, type RetailerStatus } from "@/shared/constants";

/** "Customer", or "Retailer" with where the approval stands. */
export function BuyerTypeBadge({ type, approval }: { type: BuyerType; approval?: RetailerStatus | null }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      {BUYER_TYPES[type]}
      {approval && <StatusBadge status={approval} />}
    </span>
  );
}

/** The login is off. It says "Account", because a retailer's approval stands beside it. */
export const DisabledBadge = () => <Badge tone={ACCOUNT_STATUSES.DISABLED.tone}>Account disabled</Badge>;
