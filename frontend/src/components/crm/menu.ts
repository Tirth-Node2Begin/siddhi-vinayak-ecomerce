import {
  ClipboardList,
  FolderTree,
  History,
  LayoutDashboard,
  Package,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Store,
  Tag,
  Truck,
  UserCog,
  Users,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type { PermissionKey } from "@/shared/permissions";

export type MenuEntry = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Without it the entry is left out of the menu. */
  permission: PermissionKey;
  /** Only while the section isn't built: "it will …" */
  soon?: string;
};

/** The whole menu: docs/frontend.md §7.1. A section that gets its own page loses its `soon`. */
const MENU: { label?: string; entries: MenuEntry[] }[] = [
  {
    entries: [{ href: "/crm/", label: "Dashboard", icon: LayoutDashboard, permission: "dashboard.view" }],
  },
  {
    label: "Sell",
    entries: [
      { href: "/crm/orders/", label: "Orders", icon: ShoppingCart, permission: "orders.view" },
      {
        href: "/crm/customers/",
        label: "Customers",
        icon: Users,
        permission: "customers.view",
        soon: "show every customer with their addresses and orders",
      },
      {
        href: "/crm/retailers/",
        label: "Retailers",
        icon: Store,
        permission: "customers.view",
        soon: "show new retailers with their documents, so you can approve or reject them",
      },
    ],
  },
  {
    label: "Catalogue",
    entries: [
      {
        href: "/crm/products/",
        label: "Products",
        icon: Package,
        permission: "catalog.view",
        soon: "hold every product with its photos, sizes and prices",
      },
      {
        href: "/crm/categories/",
        label: "Categories",
        icon: FolderTree,
        permission: "catalog.view",
        soon: "sort the products into groups, such as Lighting and Street lights",
      },
      {
        href: "/crm/brands/",
        label: "Brands",
        icon: Tag,
        permission: "catalog.view",
        soon: "hold the brands you sell",
      },
    ],
  },
  {
    label: "Stock",
    entries: [
      {
        href: "/crm/inventory/",
        label: "Inventory",
        icon: Warehouse,
        permission: "catalog.view",
        soon: "show how much of everything is in stock and what is running low",
      },
      {
        href: "/crm/purchases/",
        label: "Purchases",
        icon: ClipboardList,
        permission: "purchases.view",
        soon: "record what you buy from vendors and add it to the stock",
      },
      { href: "/crm/vendors/", label: "Vendors", icon: Truck, permission: "purchases.view" },
    ],
  },
  {
    label: "Admin",
    entries: [
      {
        href: "/crm/staff/",
        label: "Staff",
        icon: UserCog,
        permission: "staff.manage",
        soon: "show who can log in here, and with which role",
      },
      {
        href: "/crm/roles/",
        label: "Roles",
        icon: ShieldCheck,
        permission: "staff.manage",
        soon: "decide what each role can see and change",
      },
      {
        href: "/crm/settings/",
        label: "Settings",
        icon: Settings,
        permission: "settings.manage",
        soon: "hold your company details, invoice numbers, delivery charges and payment options",
      },
      {
        href: "/crm/activity/",
        label: "Activity log",
        icon: History,
        permission: "activity.view",
        soon: "show who changed what, and when",
      },
    ],
  },
];

/** The sections that aren't built yet. "Change password" is in the profile menu. */
export const SOON = [
  ...MENU.flatMap((group) => group.entries.flatMap(({ href, label, soon }) => (soon ? [{ href, label, soon }] : []))),
  { href: "/crm/account/", label: "Change password", soon: "let you choose a new password" },
];

/** What this person may open. A group that ends up empty is left out. */
export const menuFor = (permissions: readonly PermissionKey[]) =>
  MENU.map((group) => ({
    ...group,
    entries: group.entries.filter((entry) => permissions.includes(entry.permission)),
  })).filter((group) => group.entries.length > 0);

/** The entry of the page that is open, also when it is a page inside that section. */
export const isOpen = (entry: MenuEntry, pathname: string) =>
  entry.href === "/crm/" ? pathname === "/crm/" : pathname.startsWith(entry.href);

const PINNED_KEY = "sv_crm_menu";
export const PINNED_CLASS = "menu-pinned";

/** Runs in <head> before the first paint, so a pinned menu doesn't slide open again on every page load. */
export const menuScript = `try{if(localStorage.getItem("${PINNED_KEY}")==="pinned")document.documentElement.classList.add("${PINNED_CLASS}")}catch{}`;

/** Pins the menu open or lets it go, and remembers the choice on this device. */
export function pinMenu() {
  const pinned = document.documentElement.classList.toggle(PINNED_CLASS);
  try {
    localStorage.setItem(PINNED_KEY, pinned ? "pinned" : "rail");
  } catch {
    // private window or storage turned off: it works until the page is reloaded
  }
}
