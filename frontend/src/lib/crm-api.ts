// What the CRM screens ask the API for, in the shapes of backend.md §8.7 to §8.10.
// The login, products, customers, retailers, stock, vendors, purchases and single orders come from the API. The rest of the
// dashboard, the order list and order steps come in later steps (docs/crm-plan.md): until then their answers come from
// sample-data.json, a copy of the demo database, and changes last until the page is reloaded. When an endpoint is ready,
// only its function here changes.
import { api, ApiError, sendFile } from "@/lib/api-client";
import type { Unit } from "@/lib/format";
import type {
  AccountStatus,
  AdjustmentReason,
  BusinessType,
  BuyerType,
  DeliveryMethod,
  EnquiryKind,
  EnquiryStatus,
  MovementType,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PurchaseStatus,
  RetailerDocumentKind,
  RetailerStatus,
  SellingMode,
  StaffState,
  StateCode,
  StockStatus,
} from "@/shared/constants";
import type { PermissionKey } from "@/shared/permissions";
import type { Settings, SettingsKey } from "@/shared/schemas/settings";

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
  /** The customer's account, when the staff member can view it. Older sample orders omit it. */
  userId?: string | null;
  /** Only on an order of sample-data.json. The steps work on those alone until POST /crm/orders/{id}/status exists. */
  isSample?: true;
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

type Sample = {
  exportedAt: string;
  me: Me;
  sales: Record<
    Period,
    { previousTotalPaise: number; points: Pick<SalesPoint, "amountPaise" | "customerOrders" | "retailerOrders">[] }
  >;
  orders: OrderDetail[];
};

const PAGE_SIZE = 25;
const DAY = 86_400_000;
const istDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }); // 2026-12-26

let loading: Promise<Sample> | undefined;

/** Moves every date by whole days, so the day of the export is always today. */
function sample(): Promise<Sample> {
  // getMe: without a login these screens stay empty too
  loading ??= getMe()
    .then(() => import("./sample-data.json"))
    .then(({ default: data }) => {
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

export const getMe = () => api<Me>("GET", "/crm/auth/me");

export const logIn = (email: string, password: string) =>
  api<Me>("POST", "/crm/auth/login", { body: { email, password } });

export const logOut = () => api("POST", "/crm/auth/logout");

/** Answers with the account as it is now. Every other login of this person ends. */
export const changePassword = (currentPassword: string, newPassword: string) =>
  api<Me>("POST", "/crm/auth/password/change", { body: { currentPassword, newPassword } });

const WAITING: Partial<Record<OrderStatus, AttentionKind>> = {
  PLACED: "CONFIRM_ORDER",
  CONFIRMED: "PACK_ORDER",
  PACKED: "DISPATCH_ORDER",
};

export async function getDashboard(period: Period): Promise<Dashboard> {
  const { permissions } = await getMe();
  const [{ sales, orders }, retailers, inventory] = await Promise.all([
    sample(),
    // the queue itself, so the tile, the menu and the bell always agree with it
    permissions.includes("customers.view") ? getRetailers({ status: "PENDING", pageSize: 5 }) : undefined,
    permissions.includes("catalog.view") ? getInventory({ stock: "low", pageSize: 1 }) : undefined,
  ]);
  const today = istDate.format(new Date());
  const count = (...statuses: OrderStatus[]) => orders.filter((order) => statuses.includes(order.status)).length;
  const attention = [
    ...orders.flatMap((order) => {
      const kind = order.paymentStatus === "REFUND_PENDING" ? "REFUND_ORDER" : WAITING[order.status];
      const since = order.events.findLast((event) => event.toStatus === order.status)?.createdAt ?? order.createdAt;
      return kind ? [{ kind, id: order.id, title: order.orderNumber, since }] : [];
    }),
    ...(retailers?.items ?? []).map((retailer) => ({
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
    retailersWaiting: retailers && {
      count: retailers.total,
      oldestSubmittedAt: retailers.items[0]?.submittedAt ?? null,
    },
    lowStock: inventory?.counts,
    openOrders: {
      toConfirm: count("PLACED"),
      toPack: count("CONFIRMED"),
      toDispatch: count("PACKED"),
      onTheWay: count("DISPATCHED", "OUT_FOR_DELIVERY"),
    },
    attention: attention.slice(0, 5),
    attentionTotal: attention.length + (retailers ? retailers.total - retailers.items.length : 0),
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
  const order = await orNull(api<OrderDetail>("GET", `/crm/orders/${encodeURIComponent(id)}`));
  if (order) return order;
  const found = (await sample()).orders.find((one) => one.id === id);
  return found ? { ...found, isSample: true } : null;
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
  const [{ orders }, me] = await Promise.all([sample(), getMe()]);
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

// ---- products (backend.md §8.8) ----

export type ProductState = "draft" | "published" | "archived";
export type ProductSort = "updatedAt:desc" | "updatedAt:asc" | "name:asc" | "name:desc";

/** GET /crm/products?… Without a state: everything but the archived ones. */
export type ProductQuery = {
  q?: string;
  /** IDs. A category includes its subcategories. */
  category?: string | null;
  state?: ProductState | null;
  sort?: ProductSort;
  page?: number;
  /** 25 when left out, at most 100 */
  pageSize?: number;
};

export type ProductListItem = {
  id: string;
  name: string;
  modelNumber: string | null;
  categoryName: string;
  /** For photoUrl() */
  photoUrl: string | null;
  variantCount: number;
  state: ProductState;
  updatedAt: string;
};

export type ProductOption = { name: string; value: string };

/** Paise without GST; null = not priced yet */
export type VariantPrices = {
  mrpPaise: number | null;
  customerPricePaise: number | null;
  retailerPricePaise: number | null;
};

export type VariantFields = {
  sku: string;
  label: string;
  /** What tells it apart: Wattage = 70 W */
  options: ProductOption[];
  lowStockLevel: number;
  sortOrder: number;
  isActive: boolean;
};

export type ProductVariant = VariantFields &
  VariantPrices & {
    id: string;
    version: number;
    stockOnHand: number;
    /** Only there for a role that may see it */
    costPricePaise?: number | null;
  };

export type ProductImage = { uploadId: string; url: string; alt: string | null; variantId: string | null };

/** GET /crm/products/{id} */
export type ProductDetail = {
  id: string;
  version: number;
  name: string;
  slug: string;
  categoryId: string;
  categoryName: string;
  modelNumber: string | null;
  shortDescription: string | null;
  description: string | null;
  hsnCode: string;
  gstRateBp: number;
  unit: Unit;
  sellingMode: SellingMode;
  /** Shown with a product for a quote: "2 to 3 weeks" */
  leadTime: string | null;
  state: ProductState;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  updatedBy: string | null;
  datasheet: { uploadId: string; url: string; name: string } | null;
  /** The first is the main photo */
  images: ProductImage[];
  specs: ProductOption[];
  variants: ProductVariant[];
};

export type ProductFields = {
  name: string;
  /** Left out: made from the name */
  slug?: string;
  categoryId: string;
  modelNumber: string | null;
  shortDescription: string | null;
  description: string | null;
  hsnCode: string;
  gstRateBp: number;
  unit: Unit;
  sellingMode: SellingMode;
  leadTime: string | null;
  datasheetUploadId: string | null;
};

/** An uploaded picture, with the address to show it */
export type Picture = { uploadId: string; url: string };

/** What a category and a subcategory have in common */
export type CatalogueEntry = {
  id: string;
  name: string;
  slug: string;
  isActive: boolean;
  /** Drafts and published ones, as Products counts them without a state filter. A category includes its subcategories. */
  productCount: number;
  archivedCount: number;
  /** Goes back with a change, so the server notices one that is based on an old version */
  updatedAt: string;
};
export type Subcategory = CatalogueEntry & {
  parentId: string | null;
  description: string | null;
  sortOrder: number;
  image: Picture | null;
};
export type Category = Subcategory & { children: Subcategory[] };

export type CategoryFields = {
  name: string;
  slug: string;
  parentId: string | null;
  description: string | null;
  imageUploadId: string | null;
  sortOrder: number;
};

/** What every change answers: the row that was written, with its new version */
export type Saved = { id: string; version: number };
type Versioned<T> = T & { version: number };

export const getProducts = (query: ProductQuery) => api<Page<ProductListItem>>("GET", "/crm/products", { query });

/** null when there is no such record */
const orNull = <T>(answer: Promise<T>): Promise<T | null> =>
  answer.catch((error) => {
    if (error instanceof ApiError && error.code === "NOT_FOUND") return null;
    throw error;
  });

export const getProduct = (id: string) => orNull(api<ProductDetail>("GET", `/crm/products/${encodeURIComponent(id)}`));

const items = async <T>(path: string) => (await api<{ items: T[] }>("GET", path)).items;

export const getCategories = () => items<Category>("/crm/categories");

type Changed = { id: string; updatedAt: string };
/** Only the fields that changed, with the updatedAt they were based on */
type Change<T> = Partial<T> & { updatedAt: string };

export const createCategory = (fields: CategoryFields, idempotencyKey: string) =>
  api<Changed>("POST", "/crm/categories", { body: fields, idempotencyKey });
export const updateCategory = (id: string, change: Change<CategoryFields>) =>
  api<Changed>("PATCH", `/crm/categories/${id}`, { body: change });
/** Refused with `blocking` in the ApiError while products or subcategories are in it */
export const deleteCategory = (id: string) => api<{ id: string }>("DELETE", `/crm/categories/${id}`);

/** Basis points: 1800 is 18% */
export const getGstRates = () => items<number>("/crm/gst-rates");

export const createProduct = (fields: ProductFields, idempotencyKey: string) =>
  api<Saved>("POST", "/crm/products", { body: fields, idempotencyKey });

export const updateProduct = (id: string, change: Versioned<Partial<ProductFields>>) =>
  api<Saved>("PATCH", `/crm/products/${id}`, { body: change });

/** The whole list, in display order */
export const saveProductImages = (id: string, body: Versioned<{ images: Omit<ProductImage, "url">[] }>) =>
  api<Saved>("PUT", `/crm/products/${id}/images`, { body });

export const saveProductSpecs = (id: string, body: Versioned<{ specs: ProductOption[] }>) =>
  api<Saved>("PUT", `/crm/products/${id}/specs`, { body });

export const setProductState = (id: string, action: "publish" | "unpublish" | "archive" | "restore", version: number) =>
  api<Saved>("POST", `/crm/products/${id}/${action}`, { body: { version } });

export const createVariant = (
  productId: string,
  fields: VariantFields & Partial<VariantPrices>,
  idempotencyKey: string,
) => api<Saved>("POST", `/crm/products/${productId}/variants`, { body: fields, idempotencyKey });

export const updateVariant = (id: string, change: Versioned<Partial<VariantFields>>) =>
  api<Saved>("PATCH", `/crm/variants/${id}`, { body: change });

export const updateVariantPrices = (id: string, prices: Versioned<VariantPrices>) =>
  api<Saved>("PATCH", `/crm/variants/${id}/prices`, { body: prices });

export async function uploadFile(
  file: File,
  purpose: "PRODUCT_IMAGE" | "PRODUCT_DATASHEET" | "CATEGORY_IMAGE" | "COMPANY_LOGO" | "PURCHASE_INVOICE",
  onProgress?: (fraction: number) => void,
  signal?: AbortSignal,
) {
  const form = new FormData();
  form.set("purpose", purpose);
  form.set("file", file);
  const { uploadId, url } = await sendFile<{ uploadId: string; url?: string }>(
    "/crm/uploads",
    form,
    onProgress,
    signal,
  );
  // a private file has no public address, only the one for staff
  return { uploadId, url: url ?? fileUrl(uploadId) };
}

/** A product photo is kept in four widths; the address from the API stands for all of them (backend.md §7.10). */
export const photoUrl = (url: string, width: 320 | 640 | 960 | 1600) => url.replace(/\.webp$/, `-${width}.webp`);

// ---- customers and retailers (backend.md §8.11) ----
// Two IDs: a customer is called by users.id, a retailer application by retailer_profiles.id. Each answer names the other one.

export type CustomerSort =
  "createdAt:desc" | "createdAt:asc" | "name:asc" | "name:desc" | "orderCount:desc" | "orderCount:asc";

/** GET /crm/customers?… Everyone who can buy, retailers too. */
export type CustomerQuery = {
  /** Name, business name, mobile or email */
  q?: string;
  type?: BuyerType | null;
  city?: string | null;
  from?: string | null;
  to?: string | null;
  minOrders?: number | null;
  maxOrders?: number | null;
  /** createdAt:desc when left out */
  sort?: CustomerSort;
  page?: number;
  /** 25 when left out, at most 100 */
  pageSize?: number;
};

export type CustomerListItem = {
  /** users.id */
  id: string;
  type: BuyerType;
  /** The person. A retailer also has a business name. */
  name: string;
  businessName: string | null;
  mobile: string | null;
  email: string;
  /** Of the default address, or else of the business */
  city: string | null;
  accountStatus: AccountStatus;
  retailerStatus: RetailerStatus | null;
  createdAt: string;
  orderCount: number;
};

export type CustomerOrder = Pick<
  OrderListItem,
  "id" | "orderNumber" | "createdAt" | "status" | "paymentStatus" | "totalPaise"
>;

export type CustomerAddress = {
  id: string;
  label: string | null;
  contactName: string;
  mobile: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  stateCode: StateCode;
  pincode: string;
  isDefault: boolean;
};

/** GET /crm/customers/{id}?ordersPage= */
export type CustomerDetail = {
  /** users.id */
  id: string;
  type: BuyerType;
  name: string;
  email: string;
  emailVerifiedAt: string | null;
  mobile: string | null;
  mobileVerifiedAt: string | null;
  accountStatus: AccountStatus;
  createdAt: string;
  retailer: { profileId: string; businessName: string; status: RetailerStatus; submittedAt: string } | null;
  /** The default one first */
  addresses: CustomerAddress[];
  orderCount: number;
  /** The latest first, 25 a page. Missing without orders.view. */
  orders?: Page<CustomerOrder>;
};

/** GET /crm/retailers?… Pending first and the oldest of them on top; then the rest, the latest first. */
export type RetailerQuery = {
  /** Business, contact or mobile */
  q?: string;
  status?: RetailerStatus | null;
  city?: string | null;
  from?: string | null;
  to?: string | null;
  page?: number;
  /** 25 when left out, at most 100 */
  pageSize?: number;
};

export type RetailerListItem = {
  /** retailer_profiles.id */
  id: string;
  /** users.id: the customer */
  userId: string;
  businessName: string;
  contactName: string;
  mobile: string | null;
  city: string;
  stateCode: StateCode;
  /** "ABCDE****F". The whole number is only in the detail. */
  panMasked: string;
  status: RetailerStatus;
  submittedAt: string;
};

export type RetailerDocument = {
  /** For fileUrl() */
  uploadId: string;
  kind: RetailerDocumentKind;
  name: string;
  mimeType: "application/pdf" | "image/jpeg" | "image/png";
  sizeBytes: number;
  uploadedAt: string;
};

/** GET /crm/retailers/{id} */
export type RetailerDetail = {
  /** retailer_profiles.id */
  id: string;
  /** users.id: the customer */
  userId: string;
  businessName: string;
  businessType: BusinessType;
  contactName: string;
  mobile: string | null;
  mobileVerifiedAt: string | null;
  email: string;
  accountStatus: AccountStatus;
  gstin: string;
  pan: string;
  address: { line1: string; line2: string | null; city: string; stateCode: StateCode; pincode: string };
  status: RetailerStatus;
  submittedAt: string;
  submissionCount: number;
  /** The version. A decision sends it back. */
  updatedAt: string;
  /** The server works them out. Only stateMatches may be false on a good application: it is a warning. */
  checks: {
    gstinFormat: boolean;
    gstinCheckDigit: boolean;
    panMatches: boolean;
    stateMatches: boolean;
    /** The first two digits of the GSTIN */
    gstinStateCode: string;
  };
  /** Only the ones in use, at most one of each kind */
  documents: RetailerDocument[];
  /** Required ones that aren't there. Approving is refused until this is empty. */
  missingDocuments: RetailerDocumentKind[];
  /** Oldest first */
  history: {
    id: string;
    fromStatus: RetailerStatus | null;
    toStatus: RetailerStatus;
    reason: string | null;
    /** null = the retailer, who applied */
    actorName: string | null;
    createdAt: string;
  }[];
  /** The common ones from the settings. Missing without retailers.approve. */
  rejectReasons?: string[];
};

export type RetailerAction = "approve" | "reject" | "suspend" | "reactivate";

export const getCustomers = (query: CustomerQuery) =>
  api<Page<CustomerListItem> & { cities: string[]; maxOrderCount: number }>("GET", "/crm/customers", { query });

export const getCustomer = (id: string, ordersPage = 1) =>
  orNull(api<CustomerDetail>("GET", `/crm/customers/${encodeURIComponent(id)}`, { query: { ordersPage } }));

export const getRetailers = (query: RetailerQuery) =>
  api<Page<RetailerListItem> & { cities: string[] }>("GET", "/crm/retailers", { query });

export const getRetailer = (id: string) =>
  orNull(api<RetailerDetail>("GET", `/crm/retailers/${encodeURIComponent(id)}`));

/**
 * `from` and `updatedAt` say which application was on the screen: after a new submission it is PENDING again, but
 * nobody has read it yet. If something changed since: 409 INVALID_STATUS_TRANSITION with currentStatus,
 * updatedAt and updatedBy. `reason` belongs to reject and suspend only.
 */
export const decideRetailer = (
  id: string,
  action: RetailerAction,
  body: { from: RetailerStatus; updatedAt: string; reason?: string },
) => api<{ id: string; status: RetailerStatus; updatedAt: string }>("POST", `/crm/retailers/${id}/${action}`, { body });

/** A private file. The server checks the login and the right to see it every time. */
export const fileUrl = (uploadId: string, download = false) =>
  `/api/v1/crm/files/${uploadId}${download ? "?download=1" : ""}`;

// ---- inventory, vendors and purchases (backend.md §8.9) ----

export type InventorySort = `${"name" | "sku" | "stockOnHand"}:${"asc" | "desc"}`;

/** GET /crm/inventory?… Every variant, also the discontinued ones. */
export type InventoryQuery = {
  /** SKU, product, model, variant or brand */
  q?: string;
  /** IDs. A category includes its subcategories. */
  category?: string | null;
  /** low = at or below the level, the empty ones too; out = the empty ones. Neither has discontinued variants. */
  stock?: "low" | "out" | null;
  /** true: without the discontinued ones, for choosing what to buy */
  active?: true;
  /** name:asc when left out */
  sort?: InventorySort;
  page?: number;
  /** 25 when left out, at most 100 */
  pageSize?: number;
};

export type InventoryItem = {
  /** The variant */
  id: string;
  sku: string;
  variantLabel: string;
  productId: string;
  productName: string;
  modelNumber: string | null;
  categoryName: string;
  unit: Unit;
  gstRateBp: number;
  stockOnHand: number;
  lowStockLevel: number;
  /** DISCONTINUED: the variant is switched off or its product archived, whatever is left of it */
  status: StockStatus;
  /** The latest cost without GST. Only there for a role that may see it. */
  costPricePaise?: number | null;
};

/** `counts` covers the whole shop whatever the query. low and out share no variant; ?stock=low lists both. */
export type Inventory = Page<InventoryItem> & { counts: { low: number; out: number } };

export const getInventory = (query: InventoryQuery) =>
  api<Inventory>("GET", "/crm/inventory", { query: { ...query, active: query.active && "true" } });

/** GET /crm/inventory/{variantId}/movements?… */
export type MovementQuery = {
  type?: MovementType | null;
  /** Dates in India, both included: "2026-12-26" */
  from?: string | null;
  to?: string | null;
  page?: number;
};

export type StockMovement = {
  id: string;
  createdAt: string;
  type: MovementType;
  quantityChange: number;
  stockAfter: number;
  reason: AdjustmentReason | null;
  note: string | null;
  /** null = a buyer or the system */
  staffName: string | null;
  /** Only for a role that may open it, otherwise null */
  order: { id: string; orderNumber: string } | null;
  purchase: { id: string; purchaseNumber: string } | null;
};

/** The latest first, 25 a page. null when there is no such variant. */
export const getMovements = (variantId: string, query: MovementQuery) =>
  orNull(
    api<Page<StockMovement> & { variant: InventoryItem }>(
      "GET",
      `/crm/inventory/${encodeURIComponent(variantId)}/movements`,
      { query },
    ),
  );

export type StockAdjustment = {
  variantId: string;
  /** Not 0; minus takes away */
  quantityChange: number;
  reason: AdjustmentReason;
  /** Needed for OTHER */
  note: string | null;
};

/** 409 OUT_OF_STOCK with fields.quantityChange when there isn't that much */
export const adjustStock = (adjustment: StockAdjustment, idempotencyKey: string) =>
  api<{ variantId: string; stockAfter: number }>("POST", "/crm/inventory/adjustments", {
    body: adjustment,
    idempotencyKey,
  });

export type VendorFields = {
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
};
export type Vendor = VendorFields & {
  id: string;
  isActive: boolean;
  /** Goes back with a change, so the server notices one that is based on an old version */
  updatedAt: string;
};

/** GET /crm/vendors?… By name. */
export type VendorQuery = {
  /** Business, contact, phone or GSTIN */
  q?: string;
  active?: boolean;
  page?: number;
  /** 25 when left out, at most 100 */
  pageSize?: number;
};

export type VendorDetail = Vendor & {
  createdAt: string;
  purchaseCount: number;
  /** The latest 10 */
  recentPurchases: Omit<PurchaseListItem, "vendorId" | "vendorName">[];
};

export const getVendors = (query: VendorQuery) =>
  api<Page<Vendor>>("GET", "/crm/vendors", { query: { ...query, active: query.active?.toString() } });
export const getVendor = (id: string) => orNull(api<VendorDetail>("GET", `/crm/vendors/${encodeURIComponent(id)}`));
export const createVendor = (fields: VendorFields, idempotencyKey: string) =>
  api<Changed>("POST", "/crm/vendors", { body: fields, idempotencyKey });
export const updateVendor = (id: string, change: Change<VendorFields & { isActive: boolean }>) =>
  api<Changed>("PATCH", `/crm/vendors/${id}`, { body: change });

/** GET /crm/enquiries?… The latest first. */
export type EnquiryQuery = {
  /** Number, name, mobile, email, product or SKU */
  q?: string;
  status?: EnquiryStatus | null;
  kind?: EnquiryKind | null;
  page?: number;
  /** 25 when left out, at most 100 */
  pageSize?: number;
};

export type EnquiryListItem = {
  id: string;
  enquiryNumber: string;
  kind: EnquiryKind;
  status: EnquiryStatus;
  name: string;
  mobile: string;
  /** As they were when the visitor asked */
  productName: string | null;
  variantLabel: string | null;
  createdAt: string;
  assignedTo: string | null;
};

export type EnquiryDetail = EnquiryListItem & {
  email: string | null;
  message: string;
  productId: string | null;
  sku: string | null;
  unit: Unit | null;
  quantity: number | null;
  assignedToId: string | null;
  updatedAt: string;
  /** Oldest first */
  events: {
    id: string;
    fromStatus: EnquiryStatus | null;
    toStatus: EnquiryStatus | null;
    note: string | null;
    staffName: string;
    createdAt: string;
  }[];
  /** Who it can be given to */
  staff: { id: string; name: string }[];
};

export const getEnquiries = (query: EnquiryQuery) => api<Page<EnquiryListItem>>("GET", "/crm/enquiries", { query });
export const getEnquiry = (id: string) => orNull(api<EnquiryDetail>("GET", `/crm/enquiries/${encodeURIComponent(id)}`));
export const updateEnquiry = (
  id: string,
  change: Change<{ status: EnquiryStatus; assignedToId: string | null; note: string }>,
) => api<Changed>("PATCH", `/crm/enquiries/${id}`, { body: change });

export type PurchaseSort = `${"purchaseNumber" | "vendorInvoiceDate" | "totalPaise"}:${"asc" | "desc"}`;

/** GET /crm/purchases?… */
export type PurchaseQuery = {
  /** Purchase number, vendor or invoice number */
  q?: string;
  status?: PurchaseStatus | null;
  /** Its ID */
  vendor?: string | null;
  /** Dates of the vendor's invoice, both included: "2026-12-26" */
  from?: string | null;
  to?: string | null;
  /** purchaseNumber:desc when left out: the latest first */
  sort?: PurchaseSort;
  page?: number;
  /** 25 when left out, at most 100 */
  pageSize?: number;
};

export type PurchaseListItem = {
  id: string;
  purchaseNumber: string;
  vendorId: string;
  vendorName: string;
  vendorInvoiceNumber: string;
  /** "2026-12-26" */
  vendorInvoiceDate: string;
  status: PurchaseStatus;
  totalPaise: number;
  receivedAt: string | null;
};

export type PurchaseItem = {
  variantId: string;
  sku: string;
  variantLabel: string;
  productId: string;
  productName: string;
  unit: Unit;
  quantity: number;
  /** For one, without GST */
  costPricePaise: number;
  /** As it was when the purchase was last saved, like the sums */
  gstRateBp: number;
  taxablePaise: number;
  taxPaise: number;
  totalPaise: number;
};

/** GET /crm/purchases/{id} */
export type PurchaseDetail = {
  id: string;
  version: number;
  purchaseNumber: string;
  status: PurchaseStatus;
  vendor: Pick<Vendor, "id" | "name" | "gstin" | "isActive">;
  vendorInvoiceNumber: string;
  vendorInvoiceDate: string;
  /** In the order they were typed */
  items: PurchaseItem[];
  subtotalPaise: number;
  taxPaise: number;
  totalPaise: number;
  /** Private: open it with fileUrl() */
  invoice: { uploadId: string; name: string; mimeType: string; sizeBytes: number } | null;
  notes: string | null;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  receivedAt: string | null;
  receivedBy: string | null;
  cancelledAt: string | null;
  cancelledBy: string | null;
};

/** The whole draft: an edit replaces it, so what is left out is removed. */
export type PurchaseFields = {
  vendorId: string;
  vendorInvoiceNumber: string;
  vendorInvoiceDate: string;
  items: { variantId: string; quantity: number; costPricePaise: number }[];
  invoiceUploadId: string | null;
  notes: string | null;
};

type SavedPurchase = Saved & { purchaseNumber: string; status: PurchaseStatus };

export const getPurchases = (query: PurchaseQuery) => api<Page<PurchaseListItem>>("GET", "/crm/purchases", { query });
export const getPurchase = (id: string) =>
  orNull(api<PurchaseDetail>("GET", `/crm/purchases/${encodeURIComponent(id)}`));
export const createPurchase = (fields: PurchaseFields, idempotencyKey: string) =>
  api<SavedPurchase>("POST", "/crm/purchases", { body: fields, idempotencyKey });
export const updatePurchase = (id: string, change: Versioned<PurchaseFields>) =>
  api<SavedPurchase>("PATCH", `/crm/purchases/${id}`, { body: change });
/** Adds the stock and locks the purchase. Send the same key again after a lost answer. */
export const receivePurchase = (id: string, version: number, idempotencyKey: string) =>
  api<SavedPurchase>("POST", `/crm/purchases/${id}/receive`, { body: { version }, idempotencyKey });
export const cancelPurchase = (id: string, version: number) =>
  api<SavedPurchase>("POST", `/crm/purchases/${id}/cancel`, { body: { version } });

// ---- staff, roles, settings and the activity log ----

export type StaffMember = {
  id: string;
  name: string;
  email: string;
  mobile: string | null;
  role: { id: string; name: string; isSystem: boolean };
  state: StaffState;
  /** While the state is LOCKED */
  lockedUntil: string | null;
  mustChangePassword: boolean;
  lastLoginAt: string | null;
  /** false: this person has a stronger role than the one who is looking */
  canManage: boolean;
  createdAt: string;
  deactivatedAt: string | null;
  updatedAt: string;
};

export type StaffQuery = {
  q?: string;
  state?: StaffState | null;
  roleId?: string | null;
  page?: number;
  pageSize?: number;
};

/** `email` only when adding: it is the login name and stays. */
export type StaffFields = { name: string; mobile: string | null; roleId: string };

export const getStaff = (query: StaffQuery) => api<Page<StaffMember>>("GET", "/crm/staff", { query });
export const getStaffMember = (id: string) => orNull(api<StaffMember>("GET", `/crm/staff/${encodeURIComponent(id)}`));
/** The temporary password comes only this once. Never put this answer into a query or mutation cache. */
export const createStaff = (fields: StaffFields & { email: string }) =>
  api<Changed & { temporaryPassword: string }>("POST", "/crm/staff", { body: fields });
export const updateStaff = (id: string, change: Change<StaffFields>) =>
  api<Changed>("PATCH", `/crm/staff/${id}`, { body: change });
export const deactivateStaff = (id: string) => api<Changed>("POST", `/crm/staff/${id}/deactivate`);
export const reactivateStaff = (id: string) => api<Changed>("POST", `/crm/staff/${id}/reactivate`);
/** Like createStaff: shown once, never cached. */
export const resetStaffPassword = (id: string) =>
  api<Changed & { temporaryPassword: string }>("POST", `/crm/staff/${id}/reset-password`);

export type Role = {
  id: string;
  version: number;
  name: string;
  description: string | null;
  /** The Owner role: nobody can change it */
  isSystem: boolean;
  /** In the order of PERMISSIONS */
  permissionKeys: PermissionKey[];
  /** Everyone who has it, deactivated accounts too */
  staffCount: number;
  activeStaffCount: number;
  /** Whether the one who is looking may give it to somebody, or change it */
  canAssign: boolean;
  canEdit: boolean;
  updatedAt: string;
};

export type RoleFields = { name: string; description: string | null; permissionKeys: PermissionKey[] };

export const getRoles = () => items<Role>("/crm/roles");
export const getRole = (id: string) => orNull(api<Role>("GET", `/crm/roles/${encodeURIComponent(id)}`));
export const createRole = (fields: RoleFields, idempotencyKey: string) =>
  api<Saved>("POST", "/crm/roles", { body: fields, idempotencyKey });
export const updateRole = (id: string, change: Versioned<Partial<RoleFields>>) =>
  api<Saved>("PATCH", `/crm/roles/${id}`, { body: change });
export const deleteRole = (id: string) => api<{ id: string }>("DELETE", `/crm/roles/${id}`);

export type Setting<K extends SettingsKey> = {
  value: Settings[K];
  /** null while the starting value was never saved */
  updatedAt: string | null;
  /** null: nobody of the staff changed it yet */
  updatedBy: string | null;
};
export type AllSettings = { [K in SettingsKey]: Setting<K> } & { logoUrl: string | null };

export const getSettings = () => api<AllSettings>("GET", "/crm/settings");
/** Saves one key as a whole. Mistakes come back as "value.address.city". */
export const saveSetting = <K extends SettingsKey>(key: K, value: Settings[K], updatedAt: string | null) =>
  api<Setting<K> & { logoUrl: string | null }>("PUT", `/crm/settings/${key}`, { body: { updatedAt, value } });

export type ActivityEntry = {
  id: string;
  createdAt: string;
  actor: { type: "STAFF" | "USER" | "SYSTEM"; id: string | null; name: string | null };
  /** "product.updated" */
  action: string;
  record: {
    type: string;
    id: string;
    /** null: it is gone, or not for this person to see */
    label: string | null;
    /** The page to open: the record itself, or the product of a variant. null: it can't be opened. */
    openId: string | null;
  };
  /** Only what changed. `hidden`: that it changed may be seen, but not the values. */
  changes: { field: string; before: unknown; after: unknown; hidden: boolean }[];
};

export type ActivityQuery = {
  q?: string;
  staffId?: string | null;
  entityType?: string | null;
  entityId?: string | null;
  action?: string | null;
  from?: string | null;
  to?: string | null;
  page?: number;
  pageSize?: number;
};

/** `staff`: everyone who can be chosen in the filter, also those who left */
export type Activity = Page<ActivityEntry> & { staff: { id: string; name: string }[] };

export const getActivity = (query: ActivityQuery) => api<Activity>("GET", "/crm/activity", { query });
