import Image from "next/image";
import { Cable, Fan, LayoutGrid, Lightbulb, Radar, Snowflake, Sun, ToggleRight } from "lucide-react";

import { cn } from "@/lib/cn";
import type { PlaceholderKind, ProductImage } from "@/shared/types/catalog";

const ICON: Record<PlaceholderKind, typeof Fan> = {
  light: Lightbulb,
  sensor: Radar,
  cable: Cable,
  sun: Sun,
  fan: Fan,
  cooler: Snowflake,
  breaker: ToggleRight,
  panel: LayoutGrid,
};

/**
 * A product photo filling its (relative) parent, or a calm "photo coming
 * soon" tile when the client hasn't sent one yet.
 */
export function ProductPhoto({
  image,
  sizes,
  className,
  preload = false,
  compact = false,
}: {
  image: ProductImage;
  sizes: string;
  className?: string;
  preload?: boolean;
  /** Small thumbnails: icon only, no caption. */
  compact?: boolean;
}) {
  if (image.src === null) {
    const Icon = ICON[image.placeholder];
    return (
      <span role="img" aria-label={`${image.alt} (photo coming soon)`} className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-grey-50 text-grey-300">
        <Icon className={compact ? "size-1/2" : "size-[34%]"} strokeWidth={1.25} aria-hidden />
        {!compact && <span className="text-xs font-semibold tracking-[0.04em] text-grey-500">Photo coming soon</span>}
      </span>
    );
  }
  return (
    <Image
      src={image.src}
      alt={image.alt}
      fill
      sizes={sizes}
      preload={preload}
      className={cn("object-cover", className)}
      style={{ objectPosition: image.position }}
    />
  );
}
