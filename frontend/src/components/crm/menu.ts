import {
  ClipboardList,
  FolderTree,
  History,
  LayoutDashboard,
  MessageSquare,
  Package,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Store,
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
};

/** The whole menu: docs/frontend.md §7.1. */
const MENU: { label?: string; entries: MenuEntry[] }[] = [
  {
    entries: [{ href: "/crm/", label: "Dashboard", icon: LayoutDashboard, permission: "dashboard.view" }],
  },
  {
    label: "Sell",
    entries: [
      { href: "/crm/orders/", label: "Orders", icon: ShoppingCart, permission: "orders.view" },
      { href: "/crm/enquiries/", label: "Enquiries", icon: MessageSquare, permission: "enquiries.view" },
      { href: "/crm/customers/", label: "Customers", icon: Users, permission: "customers.view" },
      { href: "/crm/retailers/", label: "Retailers", icon: Store, permission: "customers.view" },
    ],
  },
  {
    label: "Catalogue",
    entries: [
      { href: "/crm/products/", label: "Products", icon: Package, permission: "catalog.view" },
      { href: "/crm/categories/", label: "Categories", icon: FolderTree, permission: "catalog.view" },
    ],
  },
  {
    label: "Stock",
    entries: [
      { href: "/crm/inventory/", label: "Inventory", icon: Warehouse, permission: "catalog.view" },
      { href: "/crm/purchases/", label: "Purchases", icon: ClipboardList, permission: "purchases.view" },
      { href: "/crm/vendors/", label: "Vendors", icon: Truck, permission: "purchases.view" },
    ],
  },
  {
    label: "Admin",
    entries: [
      { href: "/crm/staff/", label: "Staff", icon: UserCog, permission: "staff.manage" },
      { href: "/crm/roles/", label: "Roles", icon: ShieldCheck, permission: "staff.manage" },
      { href: "/crm/settings/", label: "Settings", icon: Settings, permission: "settings.manage" },
      { href: "/crm/activity/", label: "Activity log", icon: History, permission: "activity.view" },
    ],
  },
];

/** What this person may open. A group that ends up empty is left out. */
export const menuFor = (permissions: readonly PermissionKey[]) =>
  MENU.map((group) => ({
    ...group,
    entries: group.entries.filter((entry) => permissions.includes(entry.permission)),
  })).filter((group) => group.entries.length > 0);

/** Where the CRM starts for this person. A role of the shop's own may leave out the dashboard, or everything. */
export const firstPage = (permissions: readonly PermissionKey[]): Pick<MenuEntry, "href" | "label"> =>
  menuFor(permissions)[0]?.entries[0] ?? { href: "/crm/account/", label: "Your account" };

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
