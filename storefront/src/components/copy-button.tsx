"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1800);
      }}
      className="flex min-h-11 flex-none items-center gap-2 rounded-full border border-line-strong px-3.5 text-sm sm:px-4 font-medium transition-colors hover:bg-raised"
    >
      {done ? <Check size={16} /> : <Copy size={16} strokeWidth={1.75} />}
      <span aria-live="polite" className="max-sm:sr-only">{done ? "Copied" : "Copy"}</span>
    </button>
  );
}
