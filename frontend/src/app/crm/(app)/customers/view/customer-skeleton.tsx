import { PageHeader } from "@/components/crm/page-header";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { lastCustomerList } from "../last-list";

export function CustomerSkeleton() {
  return (
    <>
      <PageHeader
        back={{ href: lastCustomerList(), label: "Customers" }}
        title="Customer"
        badge={<Skeleton className="h-6 w-36" />}
      />
      <div aria-busy className="grid items-start gap-4 lg:grid-cols-3">
        <Card className="h-60 lg:order-last">
          <Skeleton className="h-5 w-24" />
        </Card>
        <Card className="h-96 lg:col-span-2">
          <Skeleton className="h-5 w-24" />
        </Card>
      </div>
    </>
  );
}
