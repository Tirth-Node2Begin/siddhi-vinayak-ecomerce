import { PageHeader } from "@/components/crm/page-header";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

export function RetailerSkeleton() {
  return (
    <>
      <PageHeader
        back={{ href: "/crm/retailers/", label: "Retailers" }}
        title="Retailer"
        badge={<Skeleton className="h-6 w-20" />}
        note={<Skeleton className="h-6 w-56" />}
      />
      <div aria-busy className="grid gap-4 md:grid-cols-2">
        <Card className="min-h-112">
          <Skeleton className="h-5 w-24" />
        </Card>
        <div className="flex flex-col gap-4">
          <Card className="h-52">
            <Skeleton className="h-5 w-24" />
          </Card>
          <Card className="min-h-56 flex-1">
            <Skeleton className="h-5 w-24" />
          </Card>
        </div>
        <Card className="h-160 md:col-span-2">
          <Skeleton className="h-5 w-24" />
        </Card>
      </div>
    </>
  );
}
