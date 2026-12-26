"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

import { cn } from "@/lib/cn";
import { usePrefersReducedMotion } from "@/hooks/use-prefers-reduced-motion";

const ROTATE_MS = 4200;

/**
 * Thin charcoal strip above the header. Messages rotate every 4.2 s, pause
 * while hovered or focused, and stay still for reduced-motion users.
 */
export function TopStrip({ phoneDisplay }: { phoneDisplay: string }) {
  const messages = [
    <>
      <b className="font-semibold text-white">GST invoice</b> on every order, ready for input credit
    </>,
    <>
      Shop owner or contractor?{" "}
      <Link href="/signup/retailer" className="text-white underline underline-offset-[3px] hover:text-red-300">
        Get trade prices
      </Link>
    </>,
    <>
      <b className="font-semibold text-white">24/7 support:</b> {phoneDisplay}
    </>,
  ];

  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    if (paused || reduced) return;
    const t = setTimeout(() => setActive((i) => (i + 1) % messages.length), ROTATE_MS);
    return () => clearTimeout(t);
  }, [active, paused, reduced, messages.length]);

  return (
    <div className="on-dark h-[38px] overflow-hidden bg-grey-950 text-[13.5px] text-grey-100">
      <div className="page-wrap flex h-full items-center justify-between gap-4">
        <div
          className="relative h-full flex-1"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          {messages.map((msg, i) => (
            <p
              key={i}
              aria-hidden={i !== active}
              inert={i !== active}
              className={cn(
                "absolute inset-0 flex items-center gap-2 truncate transition-[opacity,transform] duration-500 ease-brand",
                i === active ? "translate-y-0 opacity-100" : "translate-y-2.5 opacity-0",
              )}
            >
              <span className="truncate">{msg}</span>
            </p>
          ))}
        </div>
        <nav aria-label="Help links" className="hidden gap-[22px] whitespace-nowrap text-grey-300 md:flex">
          <Link href="/account/orders" className="hover:text-white">
            Track order
          </Link>
          <Link href="/#services" className="hover:text-white">
            Services
          </Link>
          <Link href="/contact" className="hover:text-white">
            Help
          </Link>
        </nav>
      </div>
    </div>
  );
}
