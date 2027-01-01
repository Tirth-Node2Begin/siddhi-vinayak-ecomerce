import Image from "next/image";

export function LogoTile({ large = false }: { large?: boolean }) {
  const size = large ? 52 : 36;
  return (
    <Image
      src="/images/siddhi-vinayak.webp"
      alt=""
      width={size}
      height={size}
      unoptimized
      className="shrink-0 rounded-full"
    />
  );
}

/** The tile with the name. The name stays in one line, so the closed rail cuts it off cleanly. */
export function Logo({ large = false }: { large?: boolean }) {
  return (
    <span className="flex items-center gap-3 whitespace-nowrap">
      <LogoTile large={large} />
      <span>
        <span className="block text-sm/5 font-semibold">Siddhi Vinayak</span>
        <span className="block text-xs/4 font-normal text-text-secondary">Power Solutions</span>
      </span>
    </span>
  );
}
