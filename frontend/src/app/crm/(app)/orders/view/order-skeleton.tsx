import { PageHeader } from "@/components/crm/page-header";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function OrderSkeleton() {
  return (
    <>
      <PageHeader
        back={{ href: "/crm/orders/", label: "Orders" }}
        title="Order"
        badge={<Skeleton className="h-6 w-36" />}
        note={<Skeleton className="h-6 w-56" />}
      />
      <div aria-busy className="grid gap-4 lg:grid-cols-3">
        <Card className="h-96 lg:col-span-2">
          <Skeleton className="h-5 w-24" />
        </Card>
        <Card className="h-60">
          <Skeleton className="h-5 w-24" />
        </Card>
      </div>
    </>
  );
}
