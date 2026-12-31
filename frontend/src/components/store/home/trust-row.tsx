import { cn } from "@/lib/cn";
import { Reveal } from "@/components/motion/reveal";
import { Icon } from "@/components/store/icons";
import { TRUST_POINTS } from "@/content/home";

/** Five promises on one raised panel under the hero. Fewer show on smaller screens. */
export function TrustRow() {
  return (
    <div className="page-wrap pt-5 md:pt-8">
      <ul className="grid grid-cols-1 overflow-hidden rounded-band bg-surface inset-ring inset-ring-white/8 sm:grid-cols-3 lg:grid-cols-5">
        {TRUST_POINTS.map((t, i) => (
          <li
            key={t.title}
            className={cn(
              "border-white/8 p-5 max-sm:not-first:border-t sm:not-first:border-l sm:p-6 lg:px-7 lg:py-8",
              i >= 2 && "max-sm:hidden",
              i >= 3 && "sm:max-lg:hidden",
            )}
          >
            <Reveal delay={i * 0.08} className="flex items-center gap-4 sm:block">
              <span className="grid size-12 flex-none place-items-center rounded-tile bg-red-600 text-white sm:mb-6 lg:size-14">
                <Icon name={t.icon} className="size-6 lg:size-7" />
              </span>
              <span className="block">
                <b className="block text-base leading-tight font-extrabold tracking-[-0.02em] lg:text-[19px]">{t.title}</b>
                <span className="mt-1.5 block text-sm leading-[1.45] text-pretty text-grey-600">{t.text}</span>
              </span>
            </Reveal>
          </li>
        ))}
      </ul>
    </div>
  );
}
