import { PageHeader } from "@/components/crm/page-header";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Columns } from "../../products/editor/parts";

const toCard = (height: string) => (
  <Card key={height} className={height}>
    <Skeleton className="h-5 w-24" />
  </Card>
);

export function PurchaseSkeleton({ title }: { title: string }) {
  return (
    <>
      <PageHeader
        back={{ href: "/crm/purchases/", label: "Purchases" }}
        title={title}
        note={<Skeleton className="h-6 w-56" />}
      />
      <div aria-busy>
        <Columns main={["h-60", "h-80"].map(toCard)} side={["h-64", "h-44"].map(toCard)} />
      </div>
    </>
  );
}
