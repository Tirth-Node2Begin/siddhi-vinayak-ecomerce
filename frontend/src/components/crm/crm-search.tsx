"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useDebounce } from "@/hooks/use-debounce";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import {
  getCustomers,
  getInventory,
  getOrders,
  getProducts,
  getPurchases,
  getRetailers,
  getRoles,
  getStaff,
  getVendors,
} from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { formatPhone, formatQuantity } from "@/lib/format";
import { ORDER_STATUSES, PURCHASE_STATUSES, RETAILER_STATUSES } from "@/shared/constants";
import type { PermissionKey } from "@/shared/permissions";
import { CommandSearch } from "./command-search";
import { menuFor } from "./menu";
import { PRODUCT_STATES } from "./product-state-badge";

export function CrmSearch({ page, query, onClear }: { page?: boolean; query?: string; onClear?: () => void }) {
  const { data: me } = useMe();
  const permissions = usePermissions();
  // not before the session is there: until then `can` says yes to everything
  const can = (key: PermissionKey) => !!me && !me.mustChangePassword && permissions.can(key);
  // shortcut: finds the latest 100 orders, ask the API while typing when there are more
  const { data: orders } = useQuery({
    queryKey: qk.crm.orders({ pageSize: 100 }),
    queryFn: () => getOrders({ pageSize: 100 }),
    enabled: can("orders.view"),
  });
  const [typed, setTyped] = useState("");
  const words = typed.trim();
  const settled = useDebounce(words);
  const search = { q: settled, pageSize: 5 };
  const long = words.length >= 2;
  const ready = long && settled === words;
  const products = useQuery({
    queryKey: qk.crm.products(search),
    queryFn: () => getProducts(search),
    enabled: ready && can("catalog.view"),
  });
  const customers = useQuery({
    queryKey: qk.crm.customers(search),
    queryFn: () => getCustomers(search),
    enabled: ready && can("customers.view"),
  });
  const retailers = useQuery({
    queryKey: qk.crm.retailers(search),
    queryFn: () => getRetailers(search),
    enabled: ready && can("customers.view"),
  });
  const inventory = useQuery({
    queryKey: qk.crm.inventory(search),
    queryFn: () => getInventory(search),
    enabled: ready && can("catalog.view"),
  });
  const purchases = useQuery({
    queryKey: qk.crm.purchases(search),
    queryFn: () => getPurchases(search),
    enabled: ready && can("purchases.view"),
  });
  const vendors = useQuery({
    queryKey: qk.crm.vendors(search),
    queryFn: () => getVendors(search),
    enabled: ready && can("purchases.view"),
  });
  const staff = useQuery({
    queryKey: qk.crm.staff(search),
    queryFn: () => getStaff(search),
    enabled: ready && can("staff.manage"),
  });
  const roles = useQuery({ queryKey: qk.crm.roles(), queryFn: getRoles, enabled: ready && can("staff.manage") });
  const asked = [
    can("catalog.view") && products,
    can("catalog.view") && inventory,
    can("purchases.view") && purchases,
    can("purchases.view") && vendors,
    can("customers.view") && customers,
    can("customers.view") && retailers,
    can("staff.manage") && staff,
    can("staff.manage") && roles,
  ].filter((query) => query !== false);
  // while the next letters are on their way, Enter must not open what the letters before found
  const found = <T,>(query: { data?: { items: T[] } }) => (ready ? (query.data?.items ?? []) : []);
  return (
    <CommandSearch
      onType={setTyped}
      status={
        !long || asked.length === 0
          ? undefined
          : asked.some((query) => query.isError)
            ? "Couldn't search everything. Try again."
            : !ready || asked.some((query) => !query.data)
              ? "Searching…"
              : undefined
      }
      page={page}
      query={query}
      onClear={onClear}
      groups={[
        {
          label: "Pages",
          links: menuFor(me && !me.mustChangePassword ? me.permissions : []).flatMap((group) => group.entries),
        },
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
          label: "Customers",
          found: true,
          links: found(customers).map((customer) => ({
            href: `/crm/customers/view/?id=${customer.id}`,
            label: customer.name,
            hint: [customer.businessName, customer.mobile && formatPhone(customer.mobile), customer.city]
              .filter(Boolean)
              .join(" · "),
          })),
        },
        {
          label: "Retailers",
          found: true,
          links: found(retailers).map((retailer) => ({
            href: `/crm/retailers/view/?id=${retailer.id}`,
            label: retailer.businessName,
            hint: [retailer.contactName, retailer.city, RETAILER_STATUSES[retailer.status].label].join(" · "),
          })),
        },
        {
          label: "Products",
          found: true,
          links: found(products).map((product) => ({
            href: `/crm/products/view/?id=${product.id}`,
            label: product.name,
            hint: [product.modelNumber, product.brandName, PRODUCT_STATES[product.state].label]
              .filter(Boolean)
              .join(" · "),
          })),
        },
        {
          label: "Inventory",
          codes: true,
          found: true,
          links: found(inventory).map((variant) => ({
            href: `/crm/inventory/view/?id=${variant.id}`,
            label: variant.sku,
            hint: [variant.productName, variant.variantLabel, formatQuantity(variant.stockOnHand, variant.unit)].join(
              " · ",
            ),
          })),
        },
        {
          label: "Purchases",
          codes: true,
          found: true,
          links: found(purchases).map((purchase) => ({
            href: `/crm/purchases/view/?id=${purchase.id}`,
            label: purchase.purchaseNumber,
            hint: [purchase.vendorName, purchase.vendorInvoiceNumber, PURCHASE_STATUSES[purchase.status].label].join(
              " · ",
            ),
          })),
        },
        {
          label: "Vendors",
          found: true,
          links: found(vendors).map((vendor) => ({
            href: `/crm/vendors/view/?id=${vendor.id}`,
            label: vendor.name,
            hint: [vendor.city, vendor.contactPerson].filter(Boolean).join(" · "),
          })),
        },
        {
          label: "Staff",
          found: true,
          links: found(staff).map((person) => ({
            href: `/crm/staff/view/?id=${person.id}`,
            label: person.name,
            hint: [person.role.name, person.email].join(" · "),
          })),
        },
        {
          // all of them are loaded, so the panel itself looks for what was typed
          label: "Roles",
          links: (long ? (roles.data ?? []) : []).map((role) => ({
            href: `/crm/roles/view/?id=${role.id}`,
            label: role.name,
            hint: role.description ?? undefined,
          })),
        },
      ]}
    />
  );
}
