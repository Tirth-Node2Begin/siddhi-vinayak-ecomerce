"use client";

import { Bell, KeyRound, LogOut, MenuIcon } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { CardTitle } from "@/components/ui/card";
import { Popover } from "@/components/ui/popover";
import { Sheet } from "@/components/ui/sheet";
import { Tooltip } from "@/components/ui/tooltip";
import { useDashboard } from "@/hooks/use-dashboard";
import { useMe } from "@/hooks/use-permissions";
import { cn } from "@/lib/cn";
import { AttentionList } from "./attention-list";
import { CrmSearch } from "./crm-search";
import { Logo, LogoTile } from "./logo";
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
          className="lg:hidden"
          onClick={() => setOpen(true)}
        >
          <MenuIcon aria-hidden className="size-5" />
        </Button>
      </Tooltip>
      <Sheet
        title={
          <>
            <span className="sr-only">Menu</span>
            <Logo />
          </>
        }
        className="inverse bg-bg-inverse"
        open={open}
        onOpenChange={setOpen}
      >
        <div className="-mx-2">
          <MainMenu onChoose={() => setOpen(false)} />
          <div className="mt-4 border-t border-border pt-3">
            <LogOutLink />
          </div>
        </div>
      </Sheet>
    </>
  );
}

const Dot = ({ className }: { className: string }) => (
  <span aria-hidden className={cn("absolute size-2.5 rounded-full bg-warning ring-2 ring-bg", className)} />
);

const LINK = cn(buttonClass({ variant: "ghost" }), "justify-start gap-3 rounded-badge px-3 text-[15px]/5 font-normal");

/** The initials. A click opens the account and rolls out the theme switch and the bell beside it; until then the dot is here. */
function Account() {
  const { data: me } = useMe();
  const { data } = useDashboard();
  const waiting = !!data?.attention.length;
  const hasBell = !!me && !me.mustChangePassword && me.permissions.includes("dashboard.view");
  // the bell's list takes the place of the account's; closing it leads back there
  const [panel, setPanel] = useState<"account" | "bell" | null>(null);
  const open = panel !== null;
  const close = () => setPanel(null);
  const group = useRef<HTMLDivElement>(null);
  // the buttons, the other of the two lists, or <html>, which gets every click while the theme changes
  const isOurs = (target: EventTarget | null) =>
    target === document.documentElement ||
    (target instanceof Element && (!!group.current?.contains(target) || !!target.closest('[role="dialog"]')));

  const initials = me?.name
    .split(" ")
    .map((word) => word[0])
    .slice(0, 2)
    .join("");
  const name = me ? `${me.name}, your account` : "Your account";
  return (
    <div ref={group} className="flex">
      <div
        className={cn(
          "grid transition-all duration-240",
          open ? "grid-cols-[1fr]" : "invisible translate-x-6 grid-cols-[0fr] opacity-0",
        )}
      >
        <div className="flex min-w-0 justify-end gap-2 *:last:mr-2">
          <ThemeSwitch />
          {hasBell && (
            <Popover
              label="Needs attention"
              open={panel === "bell"}
              onOpenChange={(next) => setPanel((now) => (next ? "bell" : now && "account"))}
              onInteractOutside={(event) => (isOurs(event.target) ? event.preventDefault() : close())}
              trigger={
                <Tooltip label="Needs attention" side="bottom">
                  <Button
                    size="icon"
                    aria-label={waiting ? "Needs attention: work is waiting" : "Needs attention"}
                    className="relative rounded-full"
                  >
                    <Bell aria-hidden className="size-5" />
                    {waiting && <Dot className="top-2.5 right-2.5" />}
                  </Button>
                </Tooltip>
              }
            >
              <CardTitle className="mb-1">Needs attention</CardTitle>
              <AttentionList onChoose={close} />
            </Popover>
          )}
        </div>
      </div>
      <Popover
        label="Your account"
        open={panel === "account"}
        onOpenChange={(next) => setPanel(next ? "account" : null)}
        onInteractOutside={(event) => isOurs(event.target) && event.preventDefault()}
        className="flex w-52 flex-col rounded-field p-1.5"
        trigger={
          <Tooltip label={me?.name ?? ""} side="bottom">
            <Button
              size="icon"
              aria-label={waiting && !open ? `${name}: work is waiting` : name}
              className="relative rounded-full"
            >
              {initials}
              {waiting && !open && <Dot className="top-0.5 right-0.5" />}
            </Button>
          </Tooltip>
        }
      >
        <p className="px-3 py-2 text-sm text-text-secondary">
          <span className="block font-semibold text-text">{me?.name}</span>
          {me?.role}
        </p>
        <hr className="my-1.5 border-border" />
        <Link href="/crm/account/" onClick={close} className={LINK}>
          <KeyRound aria-hidden className="size-5" />
          Change password
        </Link>
        <Link href="/crm/login/?logout=1" onClick={close} className={LINK}>
          <LogOut aria-hidden className="size-5" />
          Log out
        </Link>
      </Popover>
    </div>
  );
}

/** Stays on top on phones. From 1024 px it stands beside the page title, which leaves `--tools` free for it (Shell). */
export function TopBar({ dashboard }: { dashboard: boolean }) {
  return (
    <header className="sticky top-0 z-10 flex items-center justify-end gap-2 bg-canvas py-2 md:static md:pt-4 md:pb-0 lg:absolute lg:top-0 lg:right-6 lg:w-(--tools)">
      <div className="mr-auto flex items-center gap-2 lg:hidden">
        <MenuDrawer />
        <Link
          href="/crm/"
          aria-label="Dashboard"
          className="relative rounded-field after:absolute after:-inset-1 max-[23rem]:hidden"
        >
          <LogoTile />
        </Link>
      </div>
      {dashboard && <CrmSearch />}
      <Account />
    </header>
  );
}
