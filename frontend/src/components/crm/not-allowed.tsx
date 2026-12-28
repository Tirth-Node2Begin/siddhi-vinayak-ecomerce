import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageHeader } from "./page-header";

/** A page that this role may not open, reached by its address. */
export function NotAllowed({ title }: { title: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Card className="flex flex-col items-start gap-5 md:p-8">
        <p>You don&apos;t have access to this. Ask the owner.</p>
        <Link href="/crm/" className={buttonClass()}>
          Back to the dashboard
        </Link>
      </Card>
    </>
  );
}
