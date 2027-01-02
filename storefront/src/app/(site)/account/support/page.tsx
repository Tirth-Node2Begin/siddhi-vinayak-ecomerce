import { ArrowUpRight, CircleQuestionMark, Headset, Plus } from "lucide-react";
import type { Metadata } from "next";

import { Panel } from "@/components/account-parts";
import { CopyButton } from "@/components/copy-button";
import { LINKS } from "@/data/store";
import { requireUser } from "@/lib/auth";
import { getCatalogue } from "@/lib/catalogue";
import { isOpen } from "@/lib/order-status";
import { getOrders } from "@/lib/orders";

export const metadata: Metadata = { title: "Support", robots: { index: false } };

/** Only what this site really does today. Delivery times, returns and payment need the client's answers first (info.md 13). */
const QUESTIONS = [
  ["How do I get a price?", "Most products show it. For the ones marked Price on request, send the form on the product's page and we answer with a quote."],
  ["Where is my order?", "Open it from Orders. Each step shows its date and time: placed, confirmed, packed, dispatched and delivered."],
  ["Can I cancel an order?", "Yes, until we start packing it. Open the order and choose Cancel order."],
  ["Can I change the address on an order?", "An order keeps the address it was placed with. Until it is packed, you can cancel it and order again to another address."],
  ["How do I get a bill with my GSTIN?", "Add your business name and GSTIN to your profile. They are filled in for you at checkout."],
  ["Why is my saved list empty on another phone?", "Your cart and saved products are kept in the browser you used, so they don't move between devices."],
];

export default async function SupportPage() {
  await requireUser("/account/support");
  const { company } = await getCatalogue();
  const order = (await getOrders()).find((o) => isOpen(o.status));
  return (
    <div className="grid items-start gap-4 min-[1240px]:grid-cols-[1.3fr_1fr]">
      <Panel title="Common questions" icon={CircleQuestionMark}>
        <div className="grid gap-2">
          {QUESTIONS.map(([q, a]) => (
            <details key={q} name="support" className="group rounded-card border border-line bg-card open:bg-raised">
              <summary className="flex min-h-14 list-none items-center justify-between gap-4 px-5 font-semibold [&::-webkit-details-marker]:hidden">
                {q}
                <Plus size={18} strokeWidth={2} aria-hidden className="flex-none text-ink-3 transition-transform group-open:rotate-45" />
              </summary>
              <p className="max-w-[58ch] px-5 pb-5 leading-relaxed text-ink-2">{a}</p>
            </details>
          ))}
        </div>
      </Panel>

      <Panel title="Talk to us" icon={Headset}>
        <div className="grid gap-2">
          {[
            ["Phone", company.phone],
            ["Email", company.email],
            ...(order ? [["Have this ready", order.number]] : []),
          ].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between gap-3 rounded-card border border-line bg-card p-4">
              <div className="min-w-0">
                <p className="caps">{k}</p>
                <p className="mt-1 font-semibold break-words">{v}</p>
              </div>
              <CopyButton text={v!} label={k!.toLowerCase()} />
            </div>
          ))}
        </div>
        <address className="mt-5 text-[15px] leading-relaxed text-ink-2 not-italic">{company.address}</address>
        <a href={LINKS.map} target="_blank" rel="noreferrer" className="pill mt-4">
          Open in Google Maps
          <ArrowUpRight size={16} strokeWidth={2} />
        </a>
      </Panel>
    </div>
  );
}
