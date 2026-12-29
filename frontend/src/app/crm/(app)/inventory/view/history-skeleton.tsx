import { PageHeader } from "@/components/crm/page-header";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { lastInventoryList } from "../last-list";

export function HistorySkeleton() {
  return (
    <>
      <PageHeader
        back={{ href: lastInventoryList(), label: "Inventory" }}
        title="Stock history"
        badge={<Skeleton className="h-6 w-24" />}
      />
      <div aria-busy className="flex flex-col gap-4">
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="h-48">
            <Skeleton className="h-5 w-24" />
          </Card>
          <Card className="h-48">
            <Skeleton className="h-5 w-24" />
          </Card>
        </div>
        <Card className="h-96">
          <Skeleton className="h-5 w-24" />
        </Card>
      </div>
    </>
  );
}
