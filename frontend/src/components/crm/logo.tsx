// Both parts stand in until the client sends the logo file.

export function LogoTile() {
  return (
    // action and focus-inverse are the red and the white that stay the same in the dark theme and on charcoal
    <span
      aria-hidden
      className="grid size-9 shrink-0 place-items-center rounded-md bg-action text-sm font-semibold text-focus-inverse"
    >
      SV
    </span>
  );
}

/** The tile with the name. The name stays in one line, so the narrow menu cuts it off cleanly. */
export function Logo() {
  return (
    <span className="flex items-center gap-3 whitespace-nowrap">
      <LogoTile />
      <span>
        <span className="block text-sm/5 font-semibold">Siddhi Vinayak</span>
        <span className="block text-xs/4 font-normal text-text-secondary">Power Solutions</span>
      </span>
    </span>
  );
}
