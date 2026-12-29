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
      <div aria-busy className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          {["h-52", "h-44", "h-64"].map((height) => (
            <Card key={height} className={height}>
              <Skeleton className="h-5 w-24" />
            </Card>
          ))}
        </div>
        <Card className="h-160">
          <Skeleton className="h-5 w-24" />
        </Card>
      </div>
    </>
  );
}
