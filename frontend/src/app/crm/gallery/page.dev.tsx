"use client";

import {
  Bell,
  Building2,
  ClipboardList,
  Ellipsis,
  LogOut,
  MenuIcon,
  PackageCheck,
  Pencil,
  Plus,
  Trash2,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { BarChart } from "@/components/charts/bar-chart";
import { ChartCard } from "@/components/charts/chart-card";
import { LineChart } from "@/components/charts/line-chart";
import { RingChart } from "@/components/charts/ring-chart";
import { CommandSearch, type SearchGroup } from "@/components/crm/command-search";
import { ThemeSwitch } from "@/components/crm/theme-switch";
import { AmountPad } from "@/components/ui/amount-pad";
import { Badge } from "@/components/ui/badge";
import { Button, buttonClass } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog, Dialog } from "@/components/ui/dialog";
import { EmptyState, LoadError, StackedEmptyState } from "@/components/ui/empty-state";
import { Field, Input } from "@/components/ui/field";
import { Lamp } from "@/components/ui/lamp";
import { Loader } from "@/components/ui/loader";
import { Menu, MenuItem, MenuLabel, MenuSeparator } from "@/components/ui/menu";
import { Popover } from "@/components/ui/popover";
import { QuantityStepper } from "@/components/ui/quantity-stepper";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { SuccessButton } from "@/components/ui/success-button";
import { toast } from "@/components/ui/toaster";
import { Tooltip } from "@/components/ui/tooltip";
import {
  formatAgo,
  formatDate,
  formatDateInSentence,
  formatDateTime,
  formatMoney,
  formatMoneyShort,
  formatPhone,
  formatQuantity,
  formatRupees,
} from "@/lib/format";

// Every shared part of the CRM in every state. Only `next dev` has this page (next.config.ts).

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-xs font-semibold tracking-[0.06em] text-text-secondary uppercase">{title}</h2>
      {children}
    </section>
  );
}

const Row = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap items-center gap-3">{children}</div>
);

const SEARCH: SearchGroup[] = [
  {
    label: "Pages",
    links: ["Dashboard", "Orders", "Customers", "Retailers", "Products", "Inventory", "Vendors"].map((label) => ({
      label,
      href: `/crm/gallery/?page=${label.toLowerCase()}`,
    })),
  },
  {
    label: "Orders",
    codes: true,
    links: [
      { href: "/crm/gallery/?order=1", label: "SV-000318", hint: "Kiran Patel · Vadodara · +91 99983 20254" },
      { href: "/crm/gallery/?order=2", label: "SV-000317", hint: "Shreeji Electricals · Surat · +91 98250 11223" },
      {
        href: "/crm/gallery/?order=3",
        label: "SV-000316",
        hint: "Mehta Switchgear and Control Panels · Ahmedabad",
      },
    ],
  },
];

function TopBar() {
  return (
    <div className="flex items-center gap-2">
      <h1 className="mr-auto text-2xl/7.5 font-semibold md:text-[28px]/8.5">Gallery</h1>
      <CommandSearch groups={SEARCH} />
      <ThemeSwitch />
      <Popover
        label="Needs attention"
        trigger={
          <Tooltip label="Needs attention" side="bottom">
            <Button size="icon" aria-label="Needs attention: 2 waiting" className="relative">
              <Bell aria-hidden className="size-5" />
              <span
                aria-hidden
                className="absolute top-2.5 right-2.5 size-2.5 rounded-badge bg-warning ring-2 ring-bg"
              />
            </Button>
          </Tooltip>
        }
      >
        <CardTitle>Needs attention</CardTitle>
        <ul className="mt-2 text-sm">
          <li className="py-2">Confirm SV-000318</li>
          <li className="py-2">Review Shreeji Electricals</li>
        </ul>
      </Popover>
      <Menu
        trigger={
          <Tooltip label="Kiran Patel" side="bottom">
            <Button size="icon" aria-label="Kiran Patel">
              KP
            </Button>
          </Tooltip>
        }
      >
        <MenuLabel>
          <span className="block font-semibold text-text">Kiran Patel</span>
          Owner
        </MenuLabel>
        <MenuSeparator />
        <MenuItem>Change password</MenuItem>
        <MenuItem asChild>
          <Link href="/crm/gallery/">
            <LogOut aria-hidden className="size-5" />
            Log out
          </Link>
        </MenuItem>
      </Menu>
    </div>
  );
}

function Buttons() {
  const [busy, setBusy] = useState(false);
  return (
    <Section title="Buttons">
      <Card className="flex flex-col gap-4">
        <Row>
          <Button variant="crm-action">Mark as packed</Button>
          <Button>Edit</Button>
          <Button variant="ghost">Clear</Button>
          <Button variant="danger">Cancel order</Button>
          <Link href="/crm/gallery/" className={buttonClass({ variant: "crm-action" })}>
            <Plus aria-hidden className="size-4" />
            Add vendor (a link)
          </Link>
        </Row>
        <Row>
          <Button variant="crm-action" size="sm">
            Mark as packed
          </Button>
          <Button size="sm">Edit</Button>
          <Button size="sm" variant="ghost">
            Clear
          </Button>
          <Button size="sm" variant="danger">
            Cancel order
          </Button>
        </Row>
        <Row>
          <Tooltip label="Needs permission: Change prices">
            <Button aria-disabled onClick={() => toast.error("This must not appear.")}>
              Change prices
            </Button>
          </Tooltip>
          <Button variant="crm-action" disabled>
            Save vendor
          </Button>
          <Button
            variant="crm-action"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await wait(2000);
              setBusy(false);
            }}
          >
            Press to wait 2 s
          </Button>
          <Button variant="crm-action" loading>
            Press to wait 2 s
          </Button>
          <Button loading>Edit</Button>
          <Button size="sm" loading>
            Edit
          </Button>
          <Button size="sm">Edit</Button>
          <Button size="icon" variant="ghost" aria-label="Edit" loading>
            <Pencil aria-hidden className="size-5" />
          </Button>
        </Row>
        <Row>
          <Tooltip label="More">
            <Button size="icon" variant="ghost" aria-label="More">
              <Ellipsis aria-hidden className="size-5" />
            </Button>
          </Tooltip>
          <span className="text-sm text-text-secondary">Icon button on a card. On the ground it is white:</span>
        </Row>
      </Card>
      <Row>
        <Tooltip label="More">
          <Button size="icon" aria-label="More">
            <Ellipsis aria-hidden className="size-5" />
          </Button>
        </Tooltip>
        <Button>Edit</Button>
        <Button variant="crm-action">Mark as packed</Button>
      </Row>
      <Card inverse className="flex flex-wrap gap-3">
        <Button variant="crm-action">Save</Button>
        <Button>Discard</Button>
        <Button variant="ghost">Clear</Button>
        <Button variant="crm-action" loading>
          Save
        </Button>
        <Tooltip label="Needs permission: Change prices">
          <Button aria-disabled>Change prices</Button>
        </Tooltip>
      </Card>
    </Section>
  );
}

function SuccessButtons() {
  const [state, setState] = useState<"new" | "busy" | "done">("new");
  return (
    <Section title="Success button">
      <Card>
        <Row>
          <SuccessButton
            loading={state === "busy"}
            done={state === "done"}
            doneLabel="Approved"
            onClick={async () => {
              setState("busy");
              await wait(800);
              setState("done");
              toast.success("Shreeji Electricals is approved.");
            }}
          >
            Approve retailer
          </SuccessButton>
          <Button variant="ghost" onClick={() => setState("new")}>
            Start again
          </Button>
          <SuccessButton done doneLabel="Delivered">
            Mark as delivered
          </SuccessButton>
          <span className="text-sm text-text-secondary">was done before, so no burst</span>
        </Row>
      </Card>
    </Section>
  );
}

const STATUSES = [
  { value: "", label: "All statuses" },
  { value: "PLACED", label: "Placed" },
  { value: "PACKED", label: "Packed" },
  { value: "OUT_FOR_DELIVERY", label: "Out for delivery" },
];
const MANY = Array.from({ length: 36 }, (_, index) => ({ value: `${index}`, label: `State ${index + 1}` }));

function Fields() {
  const [status, setStatus] = useState("");
  const [state, setState] = useState("");
  const [checked, setChecked] = useState(true);
  const [period, setPeriod] = useState<"week" | "month" | "year">("week");
  return (
    <Section title="Fields">
      <Card className="grid max-w-3xl gap-5 md:grid-cols-2">
        <Field label="Vendor name" hint="As it is on their invoice">
          {(control) => <Input {...control} placeholder="Polycab India Ltd" />}
        </Field>
        <Field label="Pincode" error="Enter a 6-digit pincode.">
          {(control) => <Input {...control} inputMode="numeric" defaultValue="3900" />}
        </Field>
        <Field label="Status">
          {(control) => (
            <Select
              {...control}
              value={status}
              onValueChange={setStatus}
              options={STATUSES}
              placeholder="All statuses"
            />
          )}
        </Field>
        <Field label="State" error="Choose a state.">
          {(control) => (
            <Select {...control} value={state} onValueChange={setState} options={MANY} placeholder="Choose a state" />
          )}
        </Field>
        <Field label="GSTIN (read-only)">
          {(control) => <Input {...control} readOnly value="24AAPFU0939F1ZV" className="font-mono" />}
        </Field>
        <Field label="Disabled">{(control) => <Input {...control} disabled value="Can't be changed" />}</Field>
        <Field label="Disabled select">
          {(control) => <Select {...control} disabled value="PLACED" onValueChange={() => {}} options={STATUSES} />}
        </Field>
        <div className="md:col-span-2">
          <Checkbox checked={checked} onCheckedChange={setChecked}>
            Show on the website
          </Checkbox>
          <Checkbox
            checked={!checked}
            onCheckedChange={(next) => setChecked(!next)}
            description="Retailers still see it after they log in."
          >
            Hide the price from customers
          </Checkbox>
          <Checkbox checked disabled onCheckedChange={() => {}}>
            Change prices
          </Checkbox>
        </div>
      </Card>
      <Row>
        <Segmented
          label="Period"
          value={period}
          onValueChange={setPeriod}
          options={[
            { value: "week", label: "Week" },
            { value: "month", label: "Month" },
            { value: "year", label: "Year" },
          ]}
        />
        <span className="text-sm text-text-secondary">Chosen: {period}</span>
      </Row>
    </Section>
  );
}

function Numbers() {
  const [quantity, setQuantity] = useState(10);
  const [other, setOther] = useState(1);
  const [paise, setPaise] = useState(0);
  const [recorded, setRecorded] = useState(0);
  return (
    <Section title="Quantity stepper and amount pad">
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Card className="flex flex-col items-start gap-4">
          <QuantityStepper
            label="Quantity of Polycab wire 1.5 mm"
            value={quantity}
            onValueChange={setQuantity}
            max={12}
            limitText="Only 12 in stock"
          />
          <p className="text-sm text-text-secondary">{formatQuantity(quantity, "COIL")}, at most 12</p>
          <QuantityStepper label="Quantity of MCB" value={other} onValueChange={setOther} />
          <Field label="Quantity" error="Enter how many arrived.">
            {(control) => <QuantityStepper {...control} label="Quantity" value={other} onValueChange={setOther} />}
          </Field>
        </Card>
        <Card>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              setRecorded(paise);
            }}
            className="flex flex-col items-center gap-4"
          >
            <AmountPad aria-label="Amount received" value={paise} onValueChange={setPaise} max={1248000} />
            <Row>
              <Button type="submit" variant="crm-action" disabled={paise === 0}>
                Record payment received
              </Button>
              <Button onClick={() => setPaise(0)}>Clear</Button>
            </Row>
            <p className="text-sm text-text-secondary">
              Value: {paise} paise. Recorded: {formatMoney(recorded)}
            </p>
          </form>
        </Card>
      </div>
    </Section>
  );
}

function Overlays() {
  const [open, setOpen] = useState<"dialog" | "confirm" | "left" | "right" | "bottom" | null>(null);
  const show = (which: typeof open) => ({
    open: open === which,
    onOpenChange: (next: boolean) => setOpen(next ? which : null),
  });
  const filters = (
    <div className="flex flex-col gap-1">
      {["Placed", "Confirmed", "Packed", "Dispatched", "Delivered", "Cancelled"].map((label) => (
        <Checkbox key={label} checked={label === "Packed"} onCheckedChange={() => {}}>
          {label}
        </Checkbox>
      ))}
    </div>
  );
  const apply = (
    <>
      <Button onClick={() => setOpen(null)}>Clear</Button>
      <Button variant="crm-action" onClick={() => setOpen(null)}>
        Show 48 orders
      </Button>
    </>
  );
  return (
    <Section title="Dialogs, drawers, menus and toasts">
      <Row>
        <Button onClick={() => setOpen("dialog")}>Dialog</Button>
        <Button onClick={() => setOpen("confirm")}>Confirmation</Button>
        <Button onClick={() => setOpen("left")}>
          <MenuIcon aria-hidden className="size-4" />
          Menu drawer
        </Button>
        <Button onClick={() => setOpen("right")}>Filters, right</Button>
        <Button onClick={() => setOpen("bottom")}>Filters, bottom</Button>
        <Menu
          align="start"
          trigger={
            <Tooltip label="More">
              <Button size="icon" aria-label="More">
                <Ellipsis aria-hidden className="size-5" />
              </Button>
            </Tooltip>
          }
        >
          <MenuItem onSelect={() => toast.success("Order SV-000318 marked as packed.")}>
            <PackageCheck aria-hidden className="size-5" />
            Mark as packed
          </MenuItem>
          <MenuItem disabled>
            <Truck aria-hidden className="size-5" />
            Mark as dispatched
          </MenuItem>
          <MenuSeparator />
          <MenuItem danger onSelect={() => setOpen("confirm")}>
            <Trash2 aria-hidden className="size-5" />
            Cancel order
          </MenuItem>
        </Menu>
        <Button onClick={() => toast.success("Order SV-000318 marked as packed.")}>Toast</Button>
        <Button
          onClick={() => toast.error("Couldn't save the vendor. Check your connection and try again.", "R-8F21C")}
        >
          Error toast
        </Button>
      </Row>
      <Dialog
        {...show("dialog")}
        title="Add a note"
        description="Only staff can see it."
        footer={
          <>
            <Button onClick={() => setOpen(null)}>Go back</Button>
            <Button variant="crm-action" onClick={() => toast.error("Couldn't save the note.", "R-77A01")}>
              Save note (fails)
            </Button>
          </>
        }
      >
        <Field label="Note">{(control) => <Input {...control} />}</Field>
      </Dialog>
      <ConfirmDialog
        {...show("confirm")}
        title="Cancel this order?"
        description="Stock for 3 items will be put back."
        confirmLabel="Cancel order"
        danger
        onConfirm={() => setOpen(null)}
      />
      <Sheet {...show("left")} side="left" title="Menu">
        <nav className="flex flex-col text-[15px]/5">
          {["Dashboard", "Orders", "Customers", "Retailers"].map((label) => (
            <Link key={label} href="/crm/gallery/" className="flex min-h-11 items-center">
              {label}
            </Link>
          ))}
        </nav>
      </Sheet>
      <Sheet {...show("right")} side="right" title="Filters" footer={apply}>
        {filters}
      </Sheet>
      <Sheet {...show("bottom")} side="bottom" title="Filters" footer={apply}>
        {filters}
      </Sheet>
    </Section>
  );
}

function NumberCard({
  inverse,
  label,
  value,
  children,
}: {
  inverse?: boolean;
  label: string;
  value: string;
  children: ReactNode;
}) {
  return (
    <Card asChild inverse={inverse}>
      <Link href="/crm/gallery/" className="flex flex-col gap-3">
        <span className="flex items-center gap-3 text-sm text-text-secondary">
          <span className="grid size-9 shrink-0 place-items-center rounded-field bg-bg-muted text-text">
            <ClipboardList aria-hidden className="size-5" />
          </span>
          {label}
        </span>
        <span className="text-3xl/9 font-semibold tracking-[-0.02em] md:text-4xl/10">{value}</span>
        {children}
      </Link>
    </Card>
  );
}

function Cards() {
  return (
    <Section title="Cards, lamps, pills and skeletons">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <NumberCard inverse label="New orders today" value="14">
          <Lamp tone="warning">3 to confirm</Lamp>
        </NumberCard>
        <NumberCard label="To dispatch" value="6">
          <Lamp tone="danger">Oldest packed 3 days ago</Lamp>
        </NumberCard>
        <NumberCard label="Retailers waiting" value="0">
          <Lamp tone="success">Nothing waiting</Lamp>
        </NumberCard>
        <NumberCard label="Low stock" value="–">
          <Lamp tone="neutral">
            <Skeleton className="my-0.5 h-4 w-24" />
          </Lamp>
        </NumberCard>
      </div>
      {[false, true].map((inverse) => (
        <Card key={`${inverse}`} inverse={inverse} className="flex flex-col gap-4">
          <CardTitle>{inverse ? "On the charcoal card" : "On a card"}</CardTitle>
          <Row>
            <Badge tone="success">Delivered</Badge>
            <Badge tone="warning">Awaiting payment</Badge>
            <Badge tone="info">Out for delivery</Badge>
            <Badge tone="neutral">Cancelled</Badge>
            <Badge tone="danger">Out of stock</Badge>
          </Row>
          <Row>
            <Lamp tone="success">All confirmed</Lamp>
            <Lamp tone="warning">3 to confirm</Lamp>
            <Lamp tone="danger">2 out of stock</Lamp>
            <Lamp tone="neutral">Loading</Lamp>
          </Row>
          <Skeleton className="h-5 w-56" />
        </Card>
      ))}
    </Section>
  );
}

function States() {
  const [run, setRun] = useState(0);
  const [retrying, setRetrying] = useState(false);
  return (
    <Section title="Empty, loading and error">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <EmptyState
            icon={Building2}
            title="No vendors yet."
            description="Add the companies you buy stock from."
            action={
              <Link href="/crm/gallery/" className={buttonClass({ variant: "crm-action" })}>
                Add vendor
              </Link>
            }
          />
        </Card>
        <Card>
          <StackedEmptyState
            icon={ClipboardList}
            title="No orders yet."
            description="They appear here as soon as someone buys."
          />
        </Card>
        <Card>
          <EmptyState title="No orders match these filters." action={<Button>Clear filters</Button>} />
        </Card>
        <Card>
          <LoadError
            title="Couldn't load the orders."
            reference="R-8F21C"
            retrying={retrying}
            onRetry={async () => {
              setRetrying(true);
              await wait(1500);
              setRetrying(false);
            }}
          />
        </Card>
        <Card>
          <Loader key={run} text="Preparing the invoice…" />
          <div className="text-center">
            <Button size="sm" variant="ghost" onClick={() => setRun(run + 1)}>
              Start again (it waits 400 ms)
            </Button>
          </div>
        </Card>
      </div>
    </Section>
  );
}

const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const month = new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" });

/** Made-up numbers that are the same on every visit. */
function points(period: "week" | "month" | "year") {
  const count = { week: 7, month: 30, year: 12 }[period];
  return Array.from({ length: count }, (_, index) => {
    const back = count - 1 - index;
    const date = period === "year" ? new Date(Date.UTC(2026, 11 - back, 1)) : new Date(Date.UTC(2026, 11, 26 - back));
    const wave = ((index * 7 + 3) % 11) + 2;
    const scale = period === "year" ? 30 : 1;
    return {
      label: (period === "year" ? month : day).format(date),
      sales: back === 0 ? 1864550 * scale : wave * 893100 * scale,
      orders: [back === 0 ? 3 : wave + 4, back === 0 ? 2 : (index * 5) % 6] as [number, number],
      unfinished: back === 0,
    };
  });
}

function Charts() {
  const [period, setPeriod] = useState<"week" | "month" | "year">("week");
  const [shown, setShown] = useState(period);
  useEffect(() => {
    const timer = setTimeout(() => setShown(period), 1000);
    return () => clearTimeout(timer);
  }, [period]);
  const data = points(shown);
  const step = shown === "year" ? "Month" : "Day";
  const total = data.reduce((sum, point) => sum + point.sales, 0);
  const sales = data.map((point) => ({ label: point.label, value: point.sales, unfinished: point.unfinished }));
  const ring = [
    { label: "To confirm", value: 3, href: "/crm/gallery/?status=placed" },
    { label: "To pack", value: 5, href: "/crm/gallery/?status=confirmed" },
    { label: "To dispatch", value: 6, href: "/crm/gallery/?status=packed" },
    { label: "On the way", value: 12, href: "/crm/gallery/?status=dispatched" },
  ];
  return (
    <Section title="Charts">
      <Segmented
        label="Period"
        value={period}
        onValueChange={setPeriod}
        options={[
          { value: "week", label: "Week" },
          { value: "month", label: "Month" },
          { value: "year", label: "Year" },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">
          <ChartCard
            title="Sales"
            figure={formatRupees(total)}
            note="₹52,000 more than the week before"
            summary={`Sales were ${formatRupees(total)}.`}
            refetching={period !== shown}
          >
            <BarChart name="Sales" step={step} data={sales} />
          </ChartCard>
          <ChartCard title="Orders" summary="Customers order more often than retailers." refetching={period !== shown}>
            <LineChart
              names={["Customers", "Retailers"]}
              step={step}
              data={data.map((point) => ({ label: point.label, values: point.orders }))}
            />
          </ChartCard>
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <ChartCard title="Open orders" compact>
            <RingChart name="open orders" step="Step" data={ring} />
          </ChartCard>
          <ChartCard title="Open orders, one step" compact>
            <RingChart
              name="open orders"
              step="Step"
              data={ring.map((row, index) => ({ ...row, value: index === 1 ? 4 : 0 }))}
            />
          </ChartCard>
          <ChartCard title="Open orders, uneven" compact>
            <RingChart
              name="open orders"
              step="Step"
              data={ring.map((row, index) => ({ label: row.label, value: index === 3 ? 1240 : index }))}
            />
          </ChartCard>
          <ChartCard title="Loading" compact loading>
            {null}
          </ChartCard>
        </div>
        <ChartCard title="Sales" figure="" note="" loading>
          {null}
        </ChartCard>
        <ChartCard title="Sales" figure="₹0" note="Nothing in the week before either" empty="No sales in this period.">
          {null}
        </ChartCard>
        <ChartCard
          title="Sales"
          error={{
            title: "Couldn't load the sales.",
            reference: "R-8F21C",
            onRetry: () => toast.success("Trying again."),
          }}
        >
          {null}
        </ChartCard>
        <ChartCard title="One sale" figure="₹480">
          <BarChart
            name="Sales"
            step="Day"
            data={sales.map((row, index) => ({ ...row, value: index === 2 ? 48000 : 0 }))}
          />
        </ChartCard>
        <ChartCard title="No orders at all">
          <LineChart
            names={["Customers", "Retailers"]}
            step="Day"
            data={data.map((point) => ({ label: point.label, values: [0, 0] }))}
          />
        </ChartCard>
        <ChartCard title="Lines that end together">
          <LineChart
            names={["Customers", "Retailers"]}
            step="Day"
            data={data.map((point, index) => ({ label: point.label, values: [index + 1, data.length] }))}
          />
        </ChartCard>
      </div>
    </Section>
  );
}

function Formats() {
  const iso = "2026-12-24T10:12:00.000Z";
  const now = Date.parse("2026-12-26T10:12:00.000Z");
  const examples = [
    ["Money in tables", formatMoney(12345650)],
    ["Money on cards", formatRupees(48230000)],
    ["Money on axes", [5000000, 12000000, 3500000000].map(formatMoneyShort).join(" · ")],
    ["Date in tables", formatDate(iso)],
    ["Date and time in tables", formatDateTime(iso)],
    ["Date in a sentence", formatDateInSentence(iso)],
    [
      "How long ago",
      ["2026-12-26T10:07:00Z", "2026-12-26T07:00:00Z", "2026-12-25T10:00:00Z", iso]
        .map((t) => formatAgo(t, now))
        .join(" · "),
    ],
    ["Phone", formatPhone("+919998320254")],
    ["Quantity", formatQuantity(12, "COIL")],
  ];
  return (
    <Section title="Words and numbers">
      <Card>
        <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">
          {examples.map(([name, text]) => (
            <div key={name} className="contents">
              <dt className="text-text-secondary">{name}</dt>
              <dd className="tabular-nums">{text}</dd>
            </div>
          ))}
        </dl>
      </Card>
    </Section>
  );
}

export default function GalleryPage() {
  return (
    <main className="mx-auto flex max-w-[1440px] flex-col gap-8 p-4 md:p-6">
      <TopBar />
      <Buttons />
      <SuccessButtons />
      <Fields />
      <Numbers />
      <Overlays />
      <Cards />
      <States />
      <Charts />
      <Formats />
    </main>
  );
}
