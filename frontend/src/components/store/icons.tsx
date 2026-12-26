import { Cable, Droplets, FileText, Gauge, Headset, LayoutGrid, LockKeyhole, ShieldCheck, Truck, Zap } from "lucide-react";
import type { LucideProps } from "lucide-react";

/** Electrical symbols lucide doesn't have, drawn on the same 24px grid. */
function svgProps(props: LucideProps) {
  const { size = 24, strokeWidth = 1.75, className, ...rest } = props;
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
    className,
    ...rest,
  };
}

/** Light cone with a 120° beam. */
function Beam(props: LucideProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M12 4v3M5 20l7-13 7 13M8.5 13.5h7" />
    </svg>
  );
}

/** Transmission tower / switchyard. */
function Tower(props: LucideProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M8 21 12 3l4 18M6 9h12M7 14h10M10 3h4" />
    </svg>
  );
}

/** Earth (ground) symbol. */
function Earth(props: LucideProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M12 3v8M6 11h12M8.5 15h7M10.5 19h3" />
    </svg>
  );
}

const ICONS = {
  drop: Droplets,
  beam: Beam,
  bolt: Zap,
  gauge: Gauge,
  grid: LayoutGrid,
  tower: Tower,
  doc: FileText,
  shield: ShieldCheck,
  truck: Truck,
  lock: LockKeyhole,
  headset: Headset,
  cable: Cable,
  earth: Earth,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, ...props }: LucideProps & { name: IconName }) {
  const Comp = ICONS[name];
  return <Comp strokeWidth={1.75} aria-hidden {...props} />;
}
