"use client";

import Link from "next/link";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useMe } from "@/hooks/use-permissions";
import { firstPage } from "./menu";
import { PageHeader } from "./page-header";

/** A page that this role may not open, reached by its address. */
export function NotAllowed({ title }: { title: string }) {
  const { data: me } = useMe();
  const start = firstPage(me?.permissions ?? []);
  return (
    <>
      <PageHeader title={title} />
      <Card className="flex flex-col items-start gap-5 md:p-8">
        <p>You don&apos;t have access to this. Ask the owner.</p>
        <Link href={start.href} className={buttonClass()}>
          {start.href === "/crm/" ? "Back to the dashboard" : `Go to ${start.label}`}
        </Link>
      </Card>
    </>
  );
}
