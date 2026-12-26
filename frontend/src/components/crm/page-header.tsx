import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/cn";

type Props = {
  title: ReactNode;
  /** Beside the title: how many there are, or the status. */
  badge?: ReactNode;
  /** One line under the title. */
  note?: ReactNode;
  back?: { href: string; label: string };
  /** The main button last. On phones they stay at the bottom of the screen. */
  actions?: ReactNode;
};

// From 1024 px the first line shares its height with the top bar (Shell), so it leaves that room free
const BESIDE_TOP_BAR = "lg:mr-[calc(var(--tools)+1rem)]";

/** The h1 of every page with what belongs to it. */
export function PageHeader({ title, badge, note, back, actions }: Props) {
  return (
    <div className="flex flex-col gap-3 pt-2 pb-5 md:pt-4 md:pb-6">
      {back && (
        <div className={cn("flex min-h-11 items-center", BESIDE_TOP_BAR)}>
          <Link href={back.href} className={cn(buttonClass({ variant: "ghost" }), "-ml-5 hover:bg-bg")}>
            <ArrowLeft aria-hidden className="size-4" />
            {back.label}
          </Link>
        </div>
      )}
      <div className={cn("flex min-h-11 items-center gap-4", !back && BESIDE_TOP_BAR)}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 tabIndex={-1} className="text-2xl/7.5 font-semibold outline-none md:text-[28px]/8.5">
              {title}
            </h1>
            {badge}
          </div>
          {note && <p className="mt-0.5 text-text-secondary">{note}</p>}
        </div>
        {actions && (
          <div
            data-bottom-bar
            className="flex gap-3 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-10 max-md:*:flex-1 max-md:border-t max-md:border-border max-md:on-card max-md:bg-bg max-md:p-4"
          >
            {actions}
          </div>
        )}
      </div>
    </div>
  );
}
