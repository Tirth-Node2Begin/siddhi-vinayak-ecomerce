import Link from "next/link";

import { cn } from "@/lib/cn";
import { ArrowNudge } from "@/components/store/ui/button";

export function SectionHeading({
  eyebrow,
  title,
  text,
  id,
  more,
  children,
  className,
}: {
  eyebrow: string;
  title: string;
  text?: string;
  id?: string;
  more?: { href: string; label: string };
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-[34px] flex flex-wrap items-end justify-between gap-6", className)}>
      <div>
        <p className="eyebrow mb-2.5 text-red-600">{eyebrow}</p>
        <h2 id={id} className="text-[28px] leading-[1.1] font-extrabold md:text-[clamp(28px,3vw,40px)]">
          {title}
        </h2>
        {text && <p className="mt-2.5 max-w-[56ch] text-grey-600">{text}</p>}
      </div>
      {more && (
        <Link href={more.href} className="group/link inline-flex items-center gap-2 text-[15px] font-bold">
          {more.label}
          <ArrowNudge className="size-[18px]" />
        </Link>
      )}
      {children}
    </div>
  );
}
