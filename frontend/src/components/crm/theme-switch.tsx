"use client";

import { Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip } from "@/components/ui/tooltip";
import { saveTheme } from "@/lib/crm-theme";

// The class on <html> is the only record of the theme: a script sets it before React starts (crm-theme.ts)
const isDark = () => document.documentElement.classList.contains("dark");

function subscribe(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function switchTheme(button: HTMLElement) {
  const apply = () => {
    const dark = document.documentElement.classList.toggle("dark");
    saveTheme(dark ? "dark" : "light");
  };
  if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) return apply();

  const { left, top, width, height } = button.getBoundingClientRect();
  const x = left + width / 2;
  const y = top + height / 2;
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  document
    .startViewTransition(apply)
    .ready.then(() =>
      document.documentElement.animate(
        { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 500, easing: "cubic-bezier(0.2, 0, 0, 1)", pseudoElement: "::view-transition-new(root)" },
      ),
    )
    // skipped, e.g. in a background tab: the theme has changed all the same
    .catch(() => {});
}

/** The new theme opens as a circle from the switch. Adapted from Kokonut UI "switch-button" (MIT, see THIRD-PARTY.md). */
export function ThemeSwitch() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  return (
    <Tooltip label="Dark theme" side="bottom">
      <Button
        size="icon"
        className="rounded-full"
        role="switch"
        aria-checked={dark}
        aria-label="Dark theme"
        onClick={(event) => switchTheme(event.currentTarget)}
      >
        <Sun aria-hidden className="size-5 dark:hidden" />
        <Moon aria-hidden className="hidden size-5 dark:block" />
      </Button>
    </Tooltip>
  );
}
