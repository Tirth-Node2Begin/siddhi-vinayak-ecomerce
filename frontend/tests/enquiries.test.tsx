// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps, ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { EnquiriesList } from "@/app/crm/(app)/enquiries/enquiries-list";
import { EnquiryView } from "@/app/crm/(app)/enquiries/view/enquiry-view";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import type { PermissionKey } from "@/shared/permissions";
import { signedIn } from "./vendor-example";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/components/ui/toaster", () => ({ toast, dismissSuccessToasts: vi.fn() }));
vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getEnquiries: vi.fn(),
  getEnquiry: vi.fn(),
  updateEnquiry: vi.fn(),
}));

const ENQUIRY: api.EnquiryDetail = {
  id: "70000000-0000-4000-8000-000000000001",
  enquiryNumber: "ENQ-000007",
  kind: "QUOTE",
  status: "NEW",
  name: "Test Asker",
  mobile: "+919000000311",
  email: "asker@example.com",
  message: "Panel for two pumps.\nPlease call.",
  productId: "80000000-0000-4000-8000-000000000001",
  productName: "Starter panel",
  variantLabel: "Star-delta",
  sku: "SP-SD",
  unit: "PIECE",
  quantity: 2,
  assignedToId: null,
  assignedTo: null,
  createdAt: "2026-12-29T06:00:00.000Z",
  updatedAt: "2026-12-29T06:00:00.000Z",
  events: [],
  staff: [{ id: "s1", name: "Test Clerk" }],
};

const signIn = (...permissions: PermissionKey[]) => vi.mocked(api.getMe).mockResolvedValue(signedIn(permissions));
function show(page: ReactNode, address: string) {
  history.replaceState(null, "", address);
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NuqsAdapter>{page}</NuqsAdapter>
    </QueryClientProvider>,
  );
}
const showEnquiry = () => show(<EnquiryView />, `/crm/enquiries/view/?id=${ENQUIRY.id}`);

beforeEach(() => {
  vi.resetAllMocks();
  Element.prototype.scrollIntoView = () => {}; // jsdom has none of these
  Element.prototype.hasPointerCapture = () => false;
  vi.stubGlobal("scrollTo", vi.fn());
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  signIn("enquiries.view", "enquiries.manage");
  vi.mocked(api.getEnquiries).mockResolvedValue({ items: [ENQUIRY], page: 1, pageSize: 25, total: 1 });
  vi.mocked(api.getEnquiry).mockResolvedValue(ENQUIRY);
  vi.mocked(api.updateEnquiry).mockResolvedValue({ id: ENQUIRY.id, updatedAt: "2026-12-29T07:00:00.000Z" });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("the list shows who asked about what, and takes its filters from the address", async () => {
  show(<EnquiriesList />, "/crm/enquiries/?q=pump&status=NEW&kind=nonsense&page=0");
  expect((await screen.findAllByText("ENQ-000007")).length).toBeGreaterThan(0);
  expect(screen.getAllByText("Starter panel · Star-delta").length).toBeGreaterThan(0);
  expect(vi.mocked(api.getEnquiries).mock.lastCall?.[0]).toEqual({ q: "pump", status: "NEW", kind: null, page: 1 });
});

test("without the right there is no list and no request", async () => {
  signIn("orders.view");
  show(<EnquiriesList />, "/crm/enquiries/");
  await waitFor(() => expect(api.getMe).toHaveBeenCalled());
  expect(api.getEnquiries).not.toHaveBeenCalled();
});

test("saves only what was changed, with the version it is based on", async () => {
  const user = userEvent.setup();
  showEnquiry();
  await screen.findByText("Panel for two pumps.", { exact: false });
  const save = screen.getByRole<HTMLButtonElement>("button", { name: "Save" });
  await user.click(save);
  expect(api.updateEnquiry).not.toHaveBeenCalled();

  await user.type(screen.getByRole("textbox", { name: "Note" }), " Called back. ");
  await user.click(save);
  await waitFor(() => expect(toast.success).toHaveBeenCalled());
  expect(vi.mocked(api.updateEnquiry).mock.calls).toEqual([
    [ENQUIRY.id, { updatedAt: ENQUIRY.updatedAt, note: "Called back." }],
  ]);
  expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Note" }).value).toBe("");
});

test("a change by someone else keeps the note and offers the latest version", async () => {
  const user = userEvent.setup();
  vi.mocked(api.updateEnquiry).mockRejectedValue(
    new ApiError(409, { code: "VERSION_CONFLICT", message: "This enquiry has changed." }),
  );
  showEnquiry();
  await user.type(await screen.findByRole("textbox", { name: "Note" }), "Mine");
  await user.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText("This enquiry has changed.");
  const before = vi.mocked(api.getEnquiry).mock.calls.length;
  await user.click(screen.getByRole("button", { name: "Load the latest" }));
  await waitFor(() => expect(vi.mocked(api.getEnquiry).mock.calls.length).toBe(before + 1));
  expect(screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Note" }).value).toBe("Mine");
});

test("who may only look gets no form", async () => {
  signIn("enquiries.view");
  showEnquiry();
  await screen.findByText("SP-SD");
  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
});
