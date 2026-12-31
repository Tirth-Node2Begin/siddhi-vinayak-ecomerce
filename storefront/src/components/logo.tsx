import Link from "next/link";

/** Placeholder mark until the client's logo file arrives (info.md Q11). */
export function Logo() {
  return (
    <Link href="/" aria-label="Siddhi Vinayak Power Solutions, home" className="flex flex-none items-center gap-2.5 rounded-control">
      <span className="grid size-10 place-items-center rounded-control bg-red-600 text-white">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="size-5">
          <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
        </svg>
      </span>
      <span className="leading-tight">
        <b className="block text-[17px] font-extrabold tracking-[-0.02em]">Siddhi Vinayak</b>
        <span className="block text-xs text-ink-2">Power Solutions</span>
      </span>
    </Link>
  );
}
