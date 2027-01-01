import Image from "next/image";
import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" aria-label="Siddhi Vinayak Power Solutions, home" className="flex flex-none items-center gap-2.5 rounded-control">
      <Image
        src="/images/siddhi-vinayak.webp"
        alt=""
        width={48}
        height={48}
        unoptimized
        className="shrink-0 rounded-full"
      />
      <span className="leading-tight max-[360px]:hidden">
        <b className="block text-[17px] font-extrabold tracking-[-0.02em]">Siddhi Vinayak</b>
        <span className="block text-xs text-ink-2">Power Solutions</span>
      </span>
    </Link>
  );
}
