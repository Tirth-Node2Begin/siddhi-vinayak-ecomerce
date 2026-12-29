"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useDebounce } from "@/hooks/use-debounce";
import { useMe, usePermissions } from "@/hooks/use-permissions";
import { getCustomers, getOrders, getProducts, getRetailers, getVendors } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { formatPhone } from "@/lib/format";
import { ORDER_STATUSES, RETAILER_STATUSES } from "@/shared/constants";
import type { PermissionKey } from "@/shared/permissions";
import { CommandSearch } from "./command-search";
import { menuFor } from "./menu";
import { PRODUCT_STATES } from "./product-state-badge";

export function CrmSearch({ page, query, onClear }: { page?: boolean; query?: string; onClear?: () => void }) {
  const { data: me } = useMe();
  const permissions = usePermissions();
  // not before the session is there: until then `can` says yes to everything
  const can = (key: PermissionKey) => !!me && permissions.can(key);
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
  const asked = [
    can("catalog.view") && products,
    can("customers.view") && customers,
    can("customers.view") && retailers,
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
