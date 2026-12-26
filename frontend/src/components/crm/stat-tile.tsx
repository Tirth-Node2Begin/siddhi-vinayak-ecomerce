import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ComponentProps } from "react";
import { Card } from "@/components/ui/card";
import { Lamp } from "@/components/ui/lamp";
import { Skeleton } from "@/components/ui/skeleton";

type Props = {
  icon: LucideIcon;
  label: string;
  /** Undefined while loading */
  value?: number;
  lamp?: { tone: ComponentProps<typeof Lamp>["tone"]; text: string };
  /** The matching list, already filtered */
  href: string;
  /** The one charcoal card of the page */
  inverse?: boolean;
};

/** A number that staff act on, with its lamp. The whole card is the link. */
export function StatTile({ icon: Icon, label, value, lamp, href, inverse }: Props) {
  return (
    <Card asChild inverse={inverse}>
      <Link href={href} className="flex flex-col gap-3">
        <span className="flex items-center gap-3 text-sm text-text-secondary max-md:min-h-10">
          <span className="grid size-9 shrink-0 place-items-center rounded-field bg-bg-muted text-text">
            <Icon aria-hidden className="size-5" />
          </span>
          {label}
        </span>
        <span className="text-3xl/9 font-semibold tracking-[-0.02em] md:text-4xl/10">
          {value === undefined ? <Skeleton className="h-9 w-14 md:h-10" /> : value.toLocaleString("en-IN")}
        </span>
        {/* narrow cards need two lines for some sentences, so the room for them is always there */}
        <span className="flex items-start max-xl:min-h-10">
          <Lamp tone={lamp?.tone ?? "neutral"}>{lamp?.text ?? <Skeleton className="my-0.5 h-4 w-24" />}</Lamp>
        </span>
      </Link>
    </Card>
  );
}
