import Image from "next/image";

/** The photo, or the first letters of the name. */
export function Avatar({ name, photo, className = "size-9 text-sm" }: { name: string; photo: string; className?: string }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span aria-hidden className={`relative grid flex-none place-items-center overflow-clip rounded-full bg-ink font-bold tracking-tight text-page ${className}`}>
      {photo ? <Image src={photo} alt="" fill unoptimized className="object-cover" /> : initials}
    </span>
  );
}
