import { cn } from "@/lib/cn";

// Both parts stand in until the client sends the logo file.

export function LogoTile({ large = false }: { large?: boolean }) {
  return (
    // action and focus-inverse are the red and the white that stay the same in the dark theme and on charcoal
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center bg-action font-semibold text-focus-inverse",
        large ? "size-13 rounded-field text-lg" : "size-9 rounded-md text-sm",
      )}
    >
      SV
    </span>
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
