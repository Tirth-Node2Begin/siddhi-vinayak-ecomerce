import { Phone } from "lucide-react";
import { formatPhone } from "@/lib/format";

/** A number to call, on a card. The negative margins give the finger room without making the line higher. */
export function PhoneLink({ number }: { number: string }) {
  return (
    <a
      href={`tel:${number}`}
      className="-mx-2 -my-2 inline-flex min-h-9 items-center gap-1.5 rounded-field px-2 whitespace-nowrap tabular-nums transition hover:bg-bg-muted pointer-coarse:-my-3 pointer-coarse:min-h-11"
    >
      <Phone aria-hidden className="size-3.5 shrink-0 text-text-secondary" />
      {formatPhone(number)}
    </a>
  );
}
