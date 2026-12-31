// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RetailerView } from "@/app/crm/(app)/retailers/view/retailer-view";
import { Toaster } from "@/components/ui/toaster";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { DEFAULT_ROLES, type PermissionKey } from "@/shared/permissions";

vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/components/crm/crm-search", () => ({ CrmSearch: () => <button>Search</button> }));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getRetailer: vi.fn(),
  decideRetailer: vi.fn(),
}));

const AT = "2026-12-24T10:05:00.000Z";
const PROFILE = "22222222-2222-7222-8222-222222222222";
const USER = "11111111-1111-7111-8111-111111111111";
const FILE = "33333333-3333-7333-8333-33333333333";

const DEMO: api.RetailerDetail = {
  id: PROFILE,
  userId: USER,
  businessName: "Demo Switch House",
  businessType: "OTHER",
  contactName: "Ravi Demo",
  mobile: "+919000000207",
  mobileVerifiedAt: AT,
  email: "ravi.demo@example.com",
  accountStatus: "ACTIVE",
  gstin: "24DEMOH1007H1ZY",
  pan: "DEMOH1007H",
  address: { line1: "27 Sample Street", line2: "Varachha", city: "Surat", stateCode: "24", pincode: "395006" },
  status: "PENDING",
  submittedAt: AT,
  submissionCount: 1,
  updatedAt: "2026-12-24T10:05:00.000Z",
  checks: { gstinFormat: true, gstinCheckDigit: true, panMatches: true, stateMatches: true, gstinStateCode: "24" },
  documents: [
    {
      uploadId: `${FILE}1`,
      kind: "GST_CERTIFICATE",
      name: "gst-certificate.pdf",
      mimeType: "application/pdf",
      sizeBytes: 900,
      uploadedAt: AT,
    },
    {
      uploadId: `${FILE}2`,
      kind: "PAN_CARD",
      name: "pan-card.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 9000,
      uploadedAt: AT,
    },
    {
      uploadId: `${FILE}3`,
      kind: "SHOP_PHOTO",
      name: "shop-photo.jpg",
      mimeType: "image/jpeg",
      sizeBytes: 9000,
      uploadedAt: AT,
    },
  ],
  missingDocuments: [],
  history: [
    {
      id: "44444444-4444-7444-8444-444444444441",
      fromStatus: null,
      toStatus: "PENDING",
      reason: null,
      actorName: null,
      createdAt: AT,
    },
  ],
  rejectReasons: ["GST certificate is not clear", "PAN does not match GSTIN"],
};

const serve = (change: Partial<api.RetailerDetail> = {}) =>
  vi.mocked(api.getRetailer).mockResolvedValue({ ...DEMO, ...change });

const signIn = (permissions: readonly PermissionKey[]) =>
  vi.mocked(api.getMe).mockResolvedValue({
    id: "s1",
    name: "Test Clerk",
    role: "Test",
    permissions: [...permissions],
    mustChangePassword: false,
  });

const head = vi.fn<typeof fetch>();
let client: QueryClient;

function show(address = `/crm/retailers/view/?id=${PROFILE}`) {
  history.replaceState(null, "", address);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <RetailerView />
      <Toaster />
    </QueryClientProvider>,
  );
}

const button = (name: string) => screen.getByRole("button", { name });
const isOff = (name: string) => button(name).getAttribute("aria-disabled") === "true";
const inDialog = () => within(screen.getByRole("dialog"));

/** Opens the dialog of a decision. */
async function ask(name: string) {
  await userEvent.click(await screen.findByRole("button", { name }));
  return screen.findByRole("dialog");
}

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  head.mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", head);
  signIn(DEFAULT_ROLES.Manager);
  serve();
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

test("shows the business, its numbers and history, and leads to the customer by the user ID", async () => {
  show();
  await screen.findByRole("heading", { level: 1, name: "Demo Switch House" });
  expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual([
    "Business info",
    "Contact",
    "History",
    "Documents",
  ]);
  expect(button("Search").parentElement).toBe(button("Reject").parentElement);
  expect(button("Search").parentElement).toBe(button("Approve").parentElement);
  expect(document.title).toBe("Demo Switch House | Siddhi Vinayak CRM");
  expect(screen.getByRole("link", { name: "Customer profile" }).getAttribute("href")).toBe(
    `/crm/customers/view/?id=${USER}`,
  );
  for (const text of ["24DEMOH1007H1ZY", "DEMOH1007H", "The retailer", "Submitted once"]) {
    expect(screen.getByText(text)).toBeTruthy();
  }
  expect(screen.getByText(/Surat 395006/).textContent).toContain("Gujarat");
});

test("another state is a warning with both names, and the retailer can still be approved", async () => {
  serve({ checks: { ...DEMO.checks, stateMatches: false, gstinStateCode: "27" } });
  show();
  const checks = await screen.findByRole("list", { name: "Automatic checks" });
  expect(checks.textContent).toContain("from Maharashtra, but the address is in Gujarat. You can still approve.");
  expect(isOff("Approve")).toBe(false);
});

test("the arrow keys go through the documents, and one that isn't there says why", async () => {
  const user = userEvent.setup();
  const { container } = show();
  await screen.findByTitle("GST certificate");
  act(() => screen.getByRole("tab", { name: "GST certificate" }).focus());
  await user.keyboard("{ArrowRight}");
  expect(screen.getByRole("tab", { name: "PAN card", selected: true })).toBe(document.activeElement);
  expect(container.querySelector("img")?.getAttribute("src")).toBe(`/api/v1/crm/files/${FILE}2`);
  await user.keyboard("{End}");
  screen.getByText("This document wasn't sent.");
});

test("a missing document says so and turns Approve off, not Reject", async () => {
  serve({ documents: DEMO.documents.slice(1), missingDocuments: ["GST_CERTIFICATE"] });
  show();
  await screen.findByText("This document is missing.");
  screen.getByText("Approve is off until the retailer sends: GST certificate.");
  expect(isOff("Approve")).toBe(true);
  expect(isOff("Reject")).toBe(false);
  await userEvent.click(button("Approve"));
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("a PDF is asked for first, and a failed one can be tried again", async () => {
  head.mockResolvedValueOnce(new Response(null, { status: 404 }));
  show();
  await screen.findByText("Couldn't load this document.");
  expect(screen.queryByTitle("GST certificate")).toBeNull();
  await userEvent.click(button("Try again"));
  expect((await screen.findByTitle("GST certificate")).getAttribute("src")).toBe(`/api/v1/crm/files/${FILE}1`);
  expect(head.mock.lastCall?.[1]).toMatchObject({ method: "HEAD", cache: "no-store", credentials: "same-origin" });
  expect(screen.getByRole("link", { name: "Download" }).getAttribute("href")).toContain("?download=1");
  expect(screen.getByRole("link", { name: "Open in a new tab" }).getAttribute("rel")).toContain("noopener");
});

test("a picture loads, is enlarged, fails and is tried again", async () => {
  const user = userEvent.setup();
  const { container } = show();
  await user.click(await screen.findByRole("tab", { name: "PAN card" }));
  const image = () => container.querySelector("img")!;
  screen.getByText("Loading the document…");
  expect(isOff("Zoom in")).toBe(true);
  fireEvent.load(image());
  expect(screen.queryByText("Loading the document…")).toBeNull();
  await user.click(button("Zoom in"));
  expect(image().style.width).toBe("150%");

  fireEvent.error(image());
  expect(container.querySelector("img")).toBeNull();
  await user.click(button("Try again"));
  expect(image().getAttribute("src")).toBe(`/api/v1/crm/files/${FILE}2`);
});

test("a replaced document takes the place of the old one", async () => {
  show();
  await screen.findByTitle("GST certificate");
  serve({ documents: [{ ...DEMO.documents[0], uploadId: `${FILE}9` }, ...DEMO.documents.slice(1)] });
  await act(() => client.invalidateQueries({ queryKey: qk.crm.retailer(PROFILE) }));
  await waitFor(() =>
    expect(screen.getByTitle("GST certificate").getAttribute("src")).toBe(`/api/v1/crm/files/${FILE}9`),
  );
});

test("a reason is needed, at most 500 characters", async () => {
  const user = userEvent.setup();
  show();
  await ask("Reject");
  const reason = screen.getByRole("textbox", { name: "Reason" });
  const send = () => user.click(inDialog().getByRole("button", { name: "Reject" }));
  await send();
  await inDialog().findByText("Fill in this field.");
  await user.type(reason, "   ");
  await send();
  await inDialog().findByText("Fill in this field.");
  fireEvent.change(reason, { target: { value: "x".repeat(501) } });
  await send();
  await inDialog().findByText("Use at most 500 characters.");
  expect(api.decideRetailer).not.toHaveBeenCalled();
});

test("a common reason fills the text, the preview shows it, and the trimmed text is sent once", async () => {
  const user = userEvent.setup();
  vi.mocked(api.decideRetailer).mockImplementation(async () => {
    serve({ status: "REJECTED" });
    return { id: PROFILE, status: "REJECTED", updatedAt: "2026-12-28T10:00:00.000Z" };
  });
  show();
  await ask("Reject");
  const refresh = vi.spyOn(client, "invalidateQueries");
  await user.click(screen.getByRole("checkbox", { name: "GST certificate is not clear" }));
  await user.type(screen.getByRole("textbox", { name: "Reason" }), ". Send page 1 again.  ");
  expect(screen.getByTestId("preview").textContent).toBe("GST certificate is not clear. Send page 1 again.");
  await user.dblClick(inDialog().getByRole("button", { name: "Reject" }));

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(vi.mocked(api.decideRetailer).mock.calls).toEqual([
    [
      PROFILE,
      "reject",
      {
        from: "PENDING",
        updatedAt: "2026-12-24T10:05:00.000Z",
        reason: "GST certificate is not clear. Send page 1 again.",
      },
    ],
  ]);
  screen.getByText("Rejected");
  await screen.findByText("Demo Switch House rejected.");
  screen.getByText("Only the retailer can correct this application and send it again.");
  expect(screen.queryByRole("button", { name: "Reject" })).toBeNull();
  await waitFor(() => expect(document.activeElement?.tagName).toBe("H1"));
  expect(refresh.mock.calls.map(([filters]) => filters?.queryKey)).toEqual([
    qk.crm.retailers(),
    qk.crm.retailer(PROFILE),
    qk.crm.customers(),
    qk.crm.customer(USER),
    qk.crm.dashboard(),
  ]);
});

test("while it is sent the dialog can't be closed", async () => {
  const user = userEvent.setup();
  vi.mocked(api.decideRetailer).mockReturnValue(new Promise(() => {}));
  show();
  await ask("Approve");
  await user.click(inDialog().getByRole("button", { name: "Approve" }));
  await waitFor(() =>
    expect(api.decideRetailer).toHaveBeenCalledWith(PROFILE, "approve", {
      from: "PENDING",
      updatedAt: "2026-12-24T10:05:00.000Z",
    }),
  );
  await user.keyboard("{Escape}");
  screen.getByRole("dialog");
});

test("an error of the server about the reason goes to the field", async () => {
  const user = userEvent.setup();
  vi.mocked(api.decideRetailer).mockRejectedValue(
    new ApiError(422, { code: "VALIDATION_FAILED", fields: { reason: "Use other words." } }),
  );
  serve({ status: "APPROVED" });
  show();
  await ask("Suspend");
  await user.type(screen.getByRole("textbox", { name: "Reason" }), "Test");
  await user.click(inDialog().getByRole("button", { name: "Suspend" }));
  await inDialog().findByText("Use other words.");
});

test("someone else was faster: the page says what changed and loads it, and the old status was sent", async () => {
  const user = userEvent.setup();
  vi.mocked(api.decideRetailer).mockRejectedValue(
    new ApiError(409, {
      code: "INVALID_STATUS_TRANSITION",
      currentStatus: "APPROVED",
      updatedAt: "2026-12-24T10:12:00.000Z",
      updatedBy: "Priya Demo",
    }),
  );
  show();
  await ask("Reject");
  await user.type(screen.getByRole("textbox", { name: "Reason" }), "Not clear");
  // the page hears of it while the dialog is open
  serve({ status: "APPROVED", updatedAt: "2026-12-24T10:12:00.000Z" });
  await act(() => client.invalidateQueries({ queryKey: qk.crm.retailer(PROFILE) }));
  const before = vi.mocked(api.getRetailer).mock.calls.length;
  await user.click(inDialog().getByRole("button", { name: "Reject" }));

  const notice = await screen.findByText(/The status is now Approved/);
  expect(notice.textContent).toMatch(/Priya Demo changed it on 24 Dec 2026, 3:42.pm/);
  expect(vi.mocked(api.decideRetailer).mock.lastCall?.[2]).toEqual({
    from: "PENDING",
    updatedAt: "2026-12-24T10:05:00.000Z",
    reason: "Not clear",
  });
  expect(vi.mocked(api.getRetailer).mock.calls.length).toBeGreaterThan(before);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  button("Suspend");
});

test("every status has its own actions", async () => {
  const names = ["Reject", "Approve", "Suspend", "Reactivate"];
  for (const [status, expected] of [
    ["PENDING", ["Reject", "Approve"]],
    ["APPROVED", ["Suspend"]],
    ["SUSPENDED", ["Reactivate"]],
    ["REJECTED", []],
  ] as const) {
    serve({ status });
    show();
    await screen.findByRole("heading", { level: 1, name: "Demo Switch House" });
    expect(names.filter((name) => screen.queryByRole("button", { name }))).toEqual(expected);
    cleanup();
  }
});

test("a role that may only look gets the reason, and nothing opens", async () => {
  signIn(DEFAULT_ROLES["Sales / Orders"]);
  serve({ rejectReasons: undefined });
  show();
  await screen.findByRole("button", { name: "Approve" });
  expect([isOff("Approve"), isOff("Reject")]).toEqual([true, true]);
  await userEvent.click(button("Reject"));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect((await screen.findByRole("tooltip")).textContent).toContain("Needs permission: Approve, reject");
});

test("without permission nothing is asked for", async () => {
  signIn(DEFAULT_ROLES["Store / Inventory"]);
  show();
  await screen.findByText(/don't have access/);
  expect(api.getRetailer).not.toHaveBeenCalled();
});

test("a right that was taken away hides what was loaded", async () => {
  const { container } = show();
  await screen.findByTitle("GST certificate");
  vi.mocked(api.getRetailer).mockRejectedValue(new ApiError(403, { code: "FORBIDDEN" }));
  await act(() => client.invalidateQueries({ queryKey: qk.crm.retailer(PROFILE) }));
  await screen.findByText(/don't have access/);
  expect(container.querySelector("iframe, img")).toBeNull();
  expect(container.textContent).not.toContain("DEMOH1007H");
  expect(document.title).not.toContain("Demo Switch House");
});

test("a wrong address, a missing record and an error are told apart", async () => {
  show("/crm/retailers/view/?id=nonsense");
  await screen.findByText("This address isn't complete.");
  expect(api.getRetailer).not.toHaveBeenCalled();
  cleanup();

  vi.mocked(api.getRetailer).mockResolvedValue(null);
  show();
  await screen.findByText("This retailer doesn't exist.");
  cleanup();

  vi.mocked(api.getRetailer).mockRejectedValueOnce(new ApiError(500, { requestId: "ref-2" }));
  show();
  expect((await screen.findByRole("alert")).textContent).toContain("ref-2");
  serve();
  await userEvent.click(button("Try again"));
  await screen.findByRole("heading", { level: 1, name: "Demo Switch House" });
});
