import { PageHeader } from "@/components/crm/page-header";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Columns } from "./parts";

const toCard = (height: string) => (
  <Card key={height} className={height}>
    <Skeleton className="h-5 w-24" />
  </Card>
);

export function EditorSkeleton({ title }: { title: string }) {
  return (
    <>
      <PageHeader
        back={{ href: "/crm/products/", label: "Products" }}
        title={title}
        note={<Skeleton className="h-6 w-56" />}
      />
      <div aria-busy>
        <Columns main={["h-240", "h-160", "h-48"].map(toCard)} side={["h-110", "h-80", "h-72"].map(toCard)} />
      </div>
    </>
  );
}
