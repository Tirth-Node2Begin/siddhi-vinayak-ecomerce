"use client";

import { useQuery } from "@tanstack/react-query";
import { Bell, KeyRound, LogOut, MenuIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CardTitle } from "@/components/ui/card";
import { Menu, MenuItem, MenuLabel, MenuSeparator } from "@/components/ui/menu";
import { Popover } from "@/components/ui/popover";
import { Sheet } from "@/components/ui/sheet";
import { Tooltip } from "@/components/ui/tooltip";
import { useDashboard } from "@/hooks/use-dashboard";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { getOrders, getVendors } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { ORDER_STATUSES } from "@/shared/constants";
import { AttentionList } from "./attention-list";
import { CommandSearch } from "./command-search";
import { Logo, LogoTile } from "./logo";
import { menuFor } from "./menu";
import { LogOutLink, MainMenu } from "./sidebar";
import { ThemeSwitch } from "./theme-switch";

function MenuDrawer() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Tooltip label="Menu" side="bottom">
        <Button
          size="icon"
          aria-label="Menu"
          aria-haspopup="dialog"
          className="md:hidden"
          onClick={() => setOpen(true)}
        >
          <MenuIcon aria-hidden className="size-5" />
        </Button>
      </Tooltip>
      <Sheet
        side="left"
        title={
          <>
            <span className="sr-only">Menu</span>
            <Logo />
          </>
        }
        className="inverse rounded-r-none bg-bg-inverse"
        open={open}
        onOpenChange={setOpen}
      >
        <div className="-mx-2">
          <MainMenu onChoose={() => setOpen(false)} />
          <div className="mt-4 border-t border-border pt-3">
            <div className="flex items-center justify-between px-3 text-sm text-text-secondary">
              Dark theme
              <ThemeSwitch />
            </div>
            <LogOutLink />
          </div>
        </div>
      </Sheet>
    </>
  );
}

function SampleTag() {
  // a finger can't hover, so a tap shows the sentence too
  const [open, setOpen] = useState(false);
  return (
    <Tooltip
      label="These are made-up orders. Changes last until you reload the page."
      side="bottom"
      open={open}
      onClick={() => setOpen(!open)}
      onBlur={() => setOpen(false)}
    >
      <button type="button" className="mr-auto flex min-h-11 shrink-0 cursor-pointer items-center lg:mr-0">
        <span className="rounded-badge border border-dashed border-border-input bg-bg px-2.5 text-xs/6.5 font-semibold text-text-secondary">
          Sample<span className="max-[23rem]:sr-only"> data</span>
        </span>
      </button>
    </Tooltip>
  );
}

function Search() {
  const { data: me } = useMe();
  const { can } = usePermissions();
  // shortcut: finds the latest 100 orders and the first 25 vendors, ask the API while typing when there are more
  const { data: orders } = useQuery({
    queryKey: qk.crm.orders({ pageSize: 100 }),
    queryFn: () => getOrders({ pageSize: 100 }),
    enabled: can("orders.view"),
  });
  const { data: vendors } = useQuery({
    queryKey: qk.crm.vendors({}),
    queryFn: () => getVendors({}),
    enabled: can("purchases.view"),
  });
  return (
    <CommandSearch
      groups={[
        { label: "Pages", links: menuFor(me?.permissions ?? []).flatMap((group) => group.entries) },
        {
          label: "Orders",
          codes: true,
          links: (orders?.items ?? []).map((order) => ({
            href: `/crm/orders/view/?id=${order.id}`,
            label: order.orderNumber,
            hint: `${order.buyerName} · ${order.city} · ${ORDER_STATUSES[order.status].label}`,
          })),
        },
        {
          label: "Vendors",
          links: (vendors?.items ?? []).map((vendor) => ({
            href: `/crm/vendors/?q=${encodeURIComponent(vendor.name)}`,
            label: vendor.name,
            hint: [vendor.city, vendor.contactPerson].filter(Boolean).join(" · "),
          })),
        },
      ]}
    />
  );
}

function NeedsAttention() {
  const [open, setOpen] = useState(false);
  const { data } = useDashboard();
  const waiting = !!data?.attention.length;
  return (
    <Popover
      label="Needs attention"
      open={open}
      onOpenChange={setOpen}
      trigger={
        <Tooltip label="Needs attention" side="bottom">
          <Button
            size="icon"
            aria-label={waiting ? "Needs attention: work is waiting" : "Needs attention"}
            className="relative"
          >
            <Bell aria-hidden className="size-5" />
            {waiting && (
              <span
                aria-hidden
                className="absolute top-2.5 right-2.5 size-2.5 rounded-badge bg-warning ring-2 ring-bg"
              />
            )}
          </Button>
        </Tooltip>
      }
    >
      <CardTitle className="mb-1">Needs attention</CardTitle>
      <AttentionList onChoose={() => setOpen(false)} />
    </Popover>
  );
}

function Profile() {
  const { data: me } = useMe();
  const initials = me?.name
    .split(" ")
    .map((word) => word[0])
    .slice(0, 2)
    .join("");
  return (
    <Menu
      trigger={
        <Tooltip label={me?.name ?? ""} side="bottom">
          <Button size="icon" aria-label={me ? `${me.name}, your account` : "Your account"}>
            {initials}
          </Button>
        </Tooltip>
      }
    >
      <MenuLabel>
        <span className="block font-semibold text-text">{me?.name}</span>
        {me?.role}
      </MenuLabel>
      <MenuSeparator />
      <MenuItem asChild>
        <Link href="/crm/account/">
          <KeyRound aria-hidden className="size-5" />
          Change password
        </Link>
      </MenuItem>
      <MenuItem asChild>
        <Link href="/crm/login/">
          <LogOut aria-hidden className="size-5" />
          Log out
        </Link>
      </MenuItem>
    </Menu>
  );
}

/** Stays on top on phones. From 1024 px it stands beside the page title, which leaves `--tools` free for it (Shell). */
export function TopBar() {
  return (
    <header className="sticky top-0 z-10 flex items-center gap-2 bg-canvas py-2 md:static md:pt-4 md:pb-0 lg:absolute lg:top-0 lg:right-6 lg:w-(--tools) lg:justify-end">
      <MenuDrawer />
      <Link
        href="/crm/"
        aria-label="Dashboard"
        className="relative rounded-field after:absolute after:-inset-1 max-[23rem]:hidden md:hidden"
      >
        <LogoTile />
      </Link>
      <SampleTag />
      <Search />
      <span className="max-md:hidden">
        <ThemeSwitch />
      </span>
      <NeedsAttention />
      <Profile />
    </header>
  );
}
