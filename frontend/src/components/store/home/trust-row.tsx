import { cn } from "@/lib/cn";
import { Icon } from "@/components/store/icons";
import { TRUST_POINTS } from "@/content/home";

/** Five promises under the hero. Fewer show on smaller screens. */
export function TrustRow() {
  return (
    <div className="border-b border-border-soft">
      <ul className="page-wrap grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-5">
        {TRUST_POINTS.map((t, i) => (
          <li
            key={t.title}
            className={cn(
              "flex items-center gap-3.5 border-border-soft px-1 py-3.5 max-sm:border-b max-sm:last:border-b-0 sm:border-r sm:px-[18px] sm:py-[22px] sm:last:border-r-0",
              i >= 2 && "max-sm:hidden",
              i >= 3 && "sm:max-lg:hidden",
              i === 2 && "sm:max-lg:border-r-0",
            )}
          >
            <span className="grid size-11 flex-none place-items-center rounded-control bg-red-50 text-red-600">
              <Icon name={t.icon} className="size-[22px]" />
            </span>
            <span>
              <b className="block text-[14.5px]">{t.title}</b>
              <small className="block text-[13px] leading-[1.35] text-grey-500">{t.text}</small>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
