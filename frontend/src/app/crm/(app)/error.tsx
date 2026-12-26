"use client";

import { Card } from "@/components/ui/card";
import { LoadError } from "@/components/ui/empty-state";

/** A page that breaks, or a file of it that doesn't arrive. The menu around it stays. */
export default function PageError() {
  return (
    <Card className="mt-4 lg:mt-15">
      <h1 className="sr-only">This page didn&apos;t load</h1>
      {/* a file that failed is not asked for again until the page is loaded again */}
      <LoadError title="Couldn't load this page." onRetry={() => location.reload()} />
    </Card>
  );
}
