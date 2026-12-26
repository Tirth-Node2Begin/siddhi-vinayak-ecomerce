// What the CRM screens ask the API for, in the shapes of backend.md §8.7 to §8.10.
// The endpoints come in later steps (docs/crm-plan.md). Until then the answers come from sample-data.json, a copy of the
// demo database, and changes last until the page is reloaded. When an endpoint is ready, only its function here changes.
import type { Unit } from "@/lib/format";
import type {
  BuyerType,
  DeliveryMethod,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  StateCode,
} from "@/shared/constants";
import type { PermissionKey } from "@/shared/permissions";

export type Page<T> = { items: T[]; page: number; pageSize: number; total: number };

/** GET /crm/auth/me */
export type Me = { id: string; name: string; role: string; permissions: PermissionKey[]; mustChangePassword: boolean };

export type Period = "week" | "month" | "year";

/** One day, or one month of the year view. `from` is a date: "2026-12-26" */
export type SalesPoint = {
  from: string;
  amountPaise: number;
  customerOrders: number;
  retailerOrders: number;
  unfinished: boolean;
};

export type AttentionKind = "CONFIRM_ORDER" | "PACK_ORDER" | "DISPATCH_ORDER" | "REFUND_ORDER" | "REVIEW_RETAILER";

/** GET /crm/dashboard?period= — a part is missing when the role may not see it */
export type Dashboard = {
  newOrders?: { today: number; toConfirm: number };
  toDispatch?: { count: number; oldestPackedAt: string | null };
  retailersWaiting?: { count: number; oldestSubmittedAt: string | null };
  lowStock?: { low: number; out: number };
  openOrders?: { toConfirm: number; toPack: number; toDispatch: number; onTheWay: number };
  /** The 5 oldest, and how many there are in all */
  attention: { kind: AttentionKind; id: string; title: string; since: string }[];
  attentionTotal: number;
  sales?: { from: string; to: string; totalPaise: number; previousTotalPaise: number; points: SalesPoint[] };
  recentOrders?: OrderListItem[];
};

export type OrderListItem = {
  id: string;
  orderNumber: string;
  createdAt: string;
  buyerType: BuyerType;
  /** The business name of a retailer */
  buyerName: string;
  city: string;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  itemCount: number;
  totalPaise: number;
};

/** GET /crm/orders/{id} */
export type OrderDetail = OrderListItem & {
  version: number;
  contactName: string;
  mobile: string;
  address: {
    line1: string;
    line2: string | null;
    landmark: string | null;
    city: string;
    stateCode: StateCode;
    pincode: string;
  };
  invoiceGstin: string | null;
  customerNote: string | null;
  items: {
    id: string;
    productName: string;
    variantLabel: string;
    sku: string;
    unit: Unit;
    quantity: number;
    returnedQuantity: number;
    unitPricePaise: number;
    gstRateBp: number;
    taxablePaise: number;
    totalPaise: number;
  }[];
  subtotalPaise: number;
  deliveryChargePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  roundOffPaise: number;
  delivery: Delivery | null;
  receiverName: string | null;
  cancelReason: string | null;
  /** Oldest first */
  events: {
    id: string;
    kind: string;
    fromStatus: OrderStatus | null;
    toStatus: OrderStatus | null;
    note: string | null;
    /** null = the system */
    actorName: string | null;
    createdAt: string;
  }[];
  payments: { id: string; method: string | null; amountPaise: number; reference: string | null; receivedAt: string }[];
  refunds: { id: string; amountPaise: number; note: string | null; createdAt: string }[];
  invoice: { invoiceNumber: string; invoiceDate: string } | null;
};

export type Delivery = {
  method: DeliveryMethod;
  carrierName: string | null;
  trackingNumber: string | null;
  vehicleNumber: string | null;
  ewayBillNumber: string | null;
  /** "2026-12-28" */
  expectedDeliveryDate: string | null;
};

export type OrderSort = "createdAt" | "totalPaise" | "orderNumber";

/** GET /crm/orders?… */
export type OrderQuery = {
  q?: string;
  status?: OrderStatus[];
  buyerType?: BuyerType | null;
  paymentStatus?: PaymentStatus | null;
  /** Dates in India, both included: "2026-12-26" */
  from?: string | null;
  to?: string | null;
  sort?: `${OrderSort}:${"asc" | "desc"}`;
  page?: number;
  /** 25 when left out, at most 100 */
  pageSize?: number;
};

export type Vendor = {
  id: string;
  name: string;
  contactPerson: string | null;
  mobile: string | null;
  email: string | null;
  gstin: string | null;
  addressLine1: string | null;
  city: string | null;
  stateCode: StateCode | null;
  pincode: string | null;
  notes: string | null;
  isActive: boolean;
};

type Sample = {
  exportedAt: string;
  me: Me;
  lowStock: { low: number; out: number };
  /** The ones that wait for approval */
  retailers: { id: string; businessName: string; submittedAt: string }[];
  sales: Record<
    Period,
    { previousTotalPaise: number; points: Pick<SalesPoint, "amountPaise" | "customerOrders" | "retailerOrders">[] }
  >;
  orders: OrderDetail[];
  vendors: Vendor[];
};

const PAGE_SIZE = 25;
const DAY = 86_400_000;
const istDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }); // 2026-12-26

let loading: Promise<Sample> | undefined;

/** Moves every date by whole days, so the day of the export is always today. */
function sample(): Promise<Sample> {
  loading ??= import("./sample-data.json").then(({ default: data }) => {
    const { exportedAt } = data;
    const today = Date.parse(istDate.format(new Date()));
    const move = today - Date.parse(istDate.format(new Date(exportedAt)));
    return JSON.parse(JSON.stringify(data), (_, value) => {
      if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d(T|$)/.test(value)) return value;
      return new Date(Date.parse(value) + move).toISOString().slice(0, value.length);
    });
  });
  // so that "Try again" does try again
  loading.catch(() => (loading = undefined));
  return loading;
}

export const getMe = async (): Promise<Me> => (await sample()).me;

const WAITING: Partial<Record<OrderStatus, AttentionKind>> = {
  PLACED: "CONFIRM_ORDER",
  CONFIRMED: "PACK_ORDER",
  PACKED: "DISPATCH_ORDER",
};

export async function getDashboard(period: Period): Promise<Dashboard> {
  const { lowStock, retailers, sales, orders } = await sample();
  const today = istDate.format(new Date());
  const count = (...statuses: OrderStatus[]) => orders.filter((order) => statuses.includes(order.status)).length;
  const attention = [
    ...orders.flatMap((order) => {
      const kind = order.paymentStatus === "REFUND_PENDING" ? "REFUND_ORDER" : WAITING[order.status];
      const since = order.events.findLast((event) => event.toStatus === order.status)?.createdAt ?? order.createdAt;
      return kind ? [{ kind, id: order.id, title: order.orderNumber, since }] : [];
    }),
    ...retailers.map((retailer) => ({
      kind: "REVIEW_RETAILER" as const,
      id: retailer.id,
      title: retailer.businessName,
      since: retailer.submittedAt,
    })),
  ].sort((a, b) => a.since.localeCompare(b.since));

  const { points, previousTotalPaise } = sales[period];
  const dates = points.map((_, i) => {
    const back = points.length - 1 - i;
    if (period !== "year") return istDate.format(Date.now() - back * DAY);
    const [year, month] = today.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1 - back, 1)).toISOString().slice(0, 10);
  });
  return {
    newOrders: {
      today: orders.filter((order) => istDate.format(new Date(order.createdAt)) === today).length,
      toConfirm: count("PLACED"),
    },
    toDispatch: {
      count: count("PACKED"),
      oldestPackedAt: attention.find((item) => item.kind === "DISPATCH_ORDER")?.since ?? null,
    },
    retailersWaiting: {
      count: retailers.length,
      oldestSubmittedAt: attention.find((item) => item.kind === "REVIEW_RETAILER")?.since ?? null,
    },
    lowStock,
    openOrders: {
      toConfirm: count("PLACED"),
      toPack: count("CONFIRMED"),
      toDispatch: count("PACKED"),
      onTheWay: count("DISPATCHED", "OUT_FOR_DELIVERY"),
    },
    attention: attention.slice(0, 5),
    attentionTotal: attention.length,
    sales: {
      from: dates[0],
      to: today,
      totalPaise: points.reduce((sum, point) => sum + point.amountPaise, 0),
      previousTotalPaise,
      points: points.map((point, i) => ({ ...point, from: dates[i], unfinished: i === points.length - 1 })),
    },
    recentOrders: orders.slice(0, 8),
  };
}

export async function getOrders(query: OrderQuery): Promise<Page<OrderListItem>> {
  const { orders } = await sample();
  const words = (query.q ?? "").toLowerCase().trim();
  const found = orders.filter((order) => {
    const day = istDate.format(new Date(order.createdAt));
    return (
      (!query.status?.length || query.status.includes(order.status)) &&
      (!query.buyerType || query.buyerType === order.buyerType) &&
      (!query.paymentStatus || query.paymentStatus === order.paymentStatus) &&
      (!query.from || day >= query.from) &&
      (!query.to || day <= query.to) &&
      [order.orderNumber, order.buyerName, order.mobile].some((text) => text.toLowerCase().includes(words))
    );
  });
  const [field, direction] = (query.sort ?? "createdAt:desc").split(":") as [OrderSort, string];
  found.sort((a, b) => (a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : 0) * (direction === "asc" ? 1 : -1));
  const { page = 1, pageSize = PAGE_SIZE } = query;
  return { items: found.slice((page - 1) * pageSize, page * pageSize), page, pageSize, total: found.length };
}

/** null when there is no such order */
export async function getOrder(id: string): Promise<OrderDetail | null> {
  return (await sample()).orders.find((order) => order.id === id) ?? null;
}

/** Dispatch takes the next invoice number (backend.md §7.8): SV/26-27/00240 → SV/26-27/00241 */
function nextInvoice(orders: OrderDetail[]) {
  const last = orders.map((order) => order.invoice?.invoiceNumber ?? "").sort()[orders.length - 1];
  return {
    invoiceNumber: last.slice(0, -5) + String(Number(last.slice(-5)) + 1).padStart(5, "0"),
    invoiceDate: istDate.format(new Date()),
  };
}

/** POST /crm/orders/{id}/status */
export async function moveOrder(
  id: string,
  change: { from: OrderStatus; to: OrderStatus; note?: string; delivery?: Delivery; receiverName?: string },
) {
  const { orders, me } = await sample();
  const index = orders.findIndex((order) => order.id === id);
  const order = orders[index];
  if (order.status !== change.from) throw new Error("This order was already changed. Reload to see the latest.");
  const createdAt = new Date().toISOString();
  orders[index] = {
    ...order,
    status: change.to,
    delivery: change.delivery ?? order.delivery,
    receiverName: change.receiverName ?? order.receiverName,
    invoice: change.to === "DISPATCHED" ? nextInvoice(orders) : order.invoice,
    events: [
      ...order.events,
      {
        id: createdAt,
        kind: "STATUS_CHANGE",
        fromStatus: change.from,
        toStatus: change.to,
        note: change.note ?? null,
        actorName: me.name,
        createdAt,
      },
    ],
  };
}

export async function getVendors(query: { q?: string; page?: number }): Promise<Page<Vendor>> {
  const { vendors } = await sample();
  const words = (query.q ?? "").toLowerCase().trim();
  const items = vendors.filter((vendor) => vendor.name.toLowerCase().includes(words));
  return { items, page: 1, pageSize: PAGE_SIZE, total: items.length };
}

/** POST /crm/vendors */
export async function addVendor(vendor: Omit<Vendor, "id" | "isActive">) {
  const { vendors } = await sample();
  vendors.unshift({ ...vendor, id: crypto.randomUUID(), isActive: true });
}
