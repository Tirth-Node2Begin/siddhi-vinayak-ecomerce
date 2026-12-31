"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";

import { Button } from "@/components/store/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/store/ui/sheet";

/** Phones and tablets: the filter rail in a bottom sheet with a live result count. */
export function FilterSheet({ activeCount, total, children }: { activeCount: number; total: number; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="secondary" size="sm" className="h-11 md:hidden">
          <SlidersHorizontal strokeWidth={1.75} aria-hidden />
          Filters
          {activeCount > 0 && (
            <span className="grid h-5 min-w-5 place-items-center rounded-full bg-grey-900 px-1.5 text-[11px] font-bold text-grey-0 tabular">
              {activeCount}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" title="Filters">
        <div className="flex-1 overflow-y-auto px-5 py-4" data-lenis-prevent>
          {children}
        </div>
        <div className="border-t border-border-soft px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">
          <Button variant="dark" size="lg" className="w-full" onClick={() => setOpen(false)}>
            Show {total} {total === 1 ? "product" : "products"}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
