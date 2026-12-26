import { Zap } from "lucide-react";

// Both parts stand in until the client sends the logo file.

export function LogoTile() {
  return (
    // focus-inverse is the white that stays white in the dark theme
    <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-field bg-brand text-focus-inverse">
      <Zap className="size-5 fill-current" />
    </span>
  );
}

/** The tile with the name. The name stays in one line, so the narrow menu cuts it off cleanly. */
export function Logo() {
  return (
    <span className="flex items-center gap-3 whitespace-nowrap">
      <LogoTile />
      <span>
        <span className="block leading-5 font-semibold">Siddhi Vinayak</span>
        <span className="block text-xs/4 text-text-secondary">Power Solutions</span>
      </span>
    </span>
  );
}
