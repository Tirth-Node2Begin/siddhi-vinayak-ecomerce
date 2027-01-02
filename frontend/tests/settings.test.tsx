// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useSyncExternalStore, type ComponentProps } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { SettingsView } from "@/app/crm/(app)/settings/settings-view";
import { recordHref } from "@/components/crm/activity-text";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { sampleInvoiceNumber, settingsSchemas } from "@/shared/schemas/settings";
import { signedIn } from "./vendor-example";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock("@/components/ui/toaster", () => ({ toast, dismissSuccessToasts: vi.fn() }));
// like Next.js: a link changes the address, and the page reads it again
const go = (href: string) => {
  history.pushState(null, "", href);
  window.dispatchEvent(new Event("address"));
};
vi.mock("next/link", () => ({
  default: (props: ComponentProps<"a">) => (
    <a
      {...props}
      onClick={(event) => {
        event.preventDefault();
        go(props.href!);
      }}
    />
  ),
}));
const watch = (changed: () => void) => {
  window.addEventListener("address", changed);
  return () => window.removeEventListener("address", changed);
};
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useRouter: () => ({ push: go }),
  useSearchParams: () => new URLSearchParams(useSyncExternalStore(watch, () => location.search)),
}));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getSettings: vi.fn(),
  saveSetting: vi.fn(),
  uploadFile: vi.fn(),
}));

const SAVED = "2026-12-24T10:12:00.000Z";
const NEWER = "2026-12-29T07:00:00.000Z";
const setting = <T,>(value: T) => ({ value, updatedAt: SAVED, updatedBy: "Priya Test" });
const SETTINGS: api.AllSettings = {
  company: setting({
    legalName: "Test Power Pvt. Ltd.",
    gstin: null,
    pan: null,
    stateCode: "24" as const,
    address: { line1: "1 Test Road", line2: null, city: "Surat", pincode: "394315" },
    phone: "+919000000301",
    whatsapp: "+919000000302",
    email: "company@example.com",
    bank: null,
    logoUploadId: null,
  }),
  invoice: setting({ prefix: "SV", footerNote: "", terms: "" }),
  pricing: setting({
    customerDisplay: "INCL_GST" as const,
    retailerDisplay: "PLUS_GST" as const,
    allowedGstRatesBp: [0, 500, 1800],
  }),
  delivery: setting({
    flatChargePaise: 10000,
    freeAboveTaxablePaise: 0,
    gstRateBp: 1800,
    serviceablePincodePrefixes: [],
  }),
  payments: setting({ onlineEnabled: true, codEnabled: false, codPincodePrefixes: ["394"], paymentWindowMinutes: 30 }),
  orders: setting({
    buyerCanCancelUntil: "CONFIRMED" as const,
    buyerCancelReasons: ["One", "Two"],
    staffCancelReasons: ["Three"],
    roundTotalToRupee: true,
  }),
  retailers: setting({ rejectReasons: ["First", "Second", "Third"] }),
  website: setting({ heroProduct: "NEWEST" as const }),
  logoUrl: null,
};

const field = (name: string | RegExp) => screen.findByRole<HTMLInputElement>("textbox", { name });
const button = (name: string | RegExp) => screen.getByRole("button", { name });

function show(section: string) {
  history.replaceState(null, "", `/crm/settings/?section=${section}`);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <SettingsView />
    </QueryClientProvider>,
  );
}
async function retype(name: string | RegExp, text: string) {
  const user = userEvent.setup();
  const input = await field(name);
  await user.clear(input);
  await user.type(input, text);
}

beforeEach(() => {
  vi.resetAllMocks();
  Element.prototype.scrollIntoView = () => {}; // jsdom has none of these
  Element.prototype.hasPointerCapture = () => false;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  URL.createObjectURL = () => "blob:test";
  URL.revokeObjectURL = () => {};
  vi.mocked(api.getMe).mockResolvedValue(signedIn(["settings.manage"]));
  vi.mocked(api.getSettings).mockResolvedValue(SETTINGS);
  vi.mocked(api.saveSetting).mockImplementation(async (_, value) => ({
    value,
    updatedAt: NEWER,
    updatedBy: "Test Clerk",
    logoUrl: null,
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("delivery: only its own key is saved, in paise and basis points", async () => {
  show("delivery");
  expect((await field("Delivery charge")).value).toBe("100.00");
  expect(screen.getByText(/Last saved 24 Dec 2026, 3:42 pm by Priya Test/)).toBeTruthy();
  await retype("Delivery charge", "1,150.50");
  await retype("GST on delivery in %", "2.5");
  await retype("Pincodes we deliver to", "394, 395 36");
  await userEvent.click(button("Save"));
  await waitFor(() => expect(toast.success).toHaveBeenCalled());
  expect(vi.mocked(api.saveSetting).mock.calls).toEqual([
    [
      "delivery",
      {
        flatChargePaise: 115050,
        freeAboveTaxablePaise: 0,
        gstRateBp: 250,
        serviceablePincodePrefixes: ["394", "395", "36"],
      },
      SAVED,
    ],
  ]);
});

test("pricing: rates are shown and typed in percent", async () => {
  show("pricing");
  expect((await field("GST rates in %")).value).toBe("0, 5, 18");
  await retype("GST rates in %", "0, 5, 5");
  await userEvent.click(button("Save"));
  await screen.findByText("5 is in the list twice.");
  expect(api.saveSetting).not.toHaveBeenCalled();
  await retype("GST rates in %", "0, 12, 18");
  await userEvent.click(button("Save"));
  await waitFor(() => expect(api.saveSetting).toHaveBeenCalled());
  expect(vi.mocked(api.saveSetting).mock.calls[0][1]).toMatchObject({ allowedGstRatesBp: [0, 1200, 1800] });
});

test("mistakes that the server finds land on their field, and nothing typed is lost", async () => {
  show("company");
  await retype("City", "Pune");
  vi.mocked(api.saveSetting).mockRejectedValueOnce(
    new ApiError(422, {
      code: "VALIDATION_FAILED",
      message: "Please fix the highlighted fields.",
      fields: { "value.address.city": "Not this city.", "value.logoUploadId": "Upload it again." },
    }),
  );
  await userEvent.click(button("Save"));
  const city = await field("City");
  await waitFor(() => expect(document.activeElement).toBe(city));
  expect([city.value, city.getAttribute("aria-invalid")]).toEqual(["Pune", "true"]);
  expect(within(screen.getByRole("group", { name: "Logo" })).getByRole("alert").textContent).toBe("Upload it again.");
  cleanup();

  show("retailers");
  await retype("Reason 2", "Other");
  vi.mocked(api.saveSetting).mockRejectedValueOnce(
    new ApiError(422, { code: "VALIDATION_FAILED", fields: { "value.rejectReasons.1": "Not this one." } }),
  );
  await userEvent.click(button("Save"));
  await screen.findByText("Not this one.");
  expect((await field("Reason 2")).getAttribute("aria-invalid")).toBe("true");
});

test("someone else was faster: what was typed stays until the latest version is loaded", async () => {
  show("invoice");
  await retype("Number prefix", "AB");
  vi.mocked(api.saveSetting).mockRejectedValueOnce(
    new ApiError(409, { code: "VERSION_CONFLICT", message: "These settings have changed." }),
  );
  await userEvent.click(button("Save"));
  await screen.findByText("These settings have changed.");
  expect((await field("Number prefix")).value).toBe("AB");
  const invoice = { ...SETTINGS.invoice, value: { ...SETTINGS.invoice.value, prefix: "NEW" }, updatedAt: NEWER };
  vi.mocked(api.getSettings).mockResolvedValue({ ...SETTINGS, invoice });
  await userEvent.click(button("Load the latest version"));
  await waitFor(async () => expect((await field("Number prefix")).value).toBe("NEW"));
  expect(screen.queryByText("Unsaved changes")).toBeNull();
});

test("another section asks first when something isn't saved, and Discard takes it back", async () => {
  const user = userEvent.setup();
  show("invoice");
  await retype("Number prefix", "AB");
  const next = screen.getByRole("link", { name: "Delivery" });
  await user.click(next);
  await user.click(button("Stay here"));
  expect((await field("Number prefix")).value).toBe("AB");
  await user.click(button("Discard"));
  expect((await field("Number prefix")).value).toBe("SV");

  await retype("Number prefix", "AB");
  // the list of phones takes the same way
  screen.getByRole("combobox", { name: "Section" }).focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Delivery" }));
  await user.click(await screen.findByRole("button", { name: "Leave page" }));
  await field("Delivery charge");
  expect(location.search).toBe("?section=delivery");
  expect(screen.queryByText("Unsaved changes")).toBeNull();
});

test("reasons are moved, removed and added with the keyboard", async () => {
  const user = userEvent.setup();
  show("retailers");
  await field("Reason 3");
  button("Move reason 3 up").focus();
  await user.keyboard("{Enter}");
  button("Remove reason 1").focus();
  await user.keyboard("{Enter}");
  expect(document.activeElement).toBe(button("Add reason"));
  await user.keyboard("{Enter}");
  await user.type(await field("Reason 3"), "third");
  await user.click(button("Save"));
  await screen.findByText("This is already in the list.");
  await retype("Reason 3", "Fourth");
  await user.click(button("Save"));
  await waitFor(() => expect(api.saveSetting).toHaveBeenCalled());
  expect(vi.mocked(api.saveSetting).mock.calls[0].slice(0, 2)).toEqual([
    "retailers",
    { rejectReasons: ["Third", "Second", "Fourth"] },
  ]);
});

test("website: staff choose which product opens the home page", async () => {
  const user = userEvent.setup();
  show("website");
  (await screen.findByRole("combobox", { name: "Product at the top of the home page" })).focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Most sold in the last 7 days" }));
  await user.click(button("Save"));
  await waitFor(() => expect(api.saveSetting).toHaveBeenCalledWith("website", { heroProduct: "BEST_SELLER_WEEK" }, SAVED));
});

test("the sample invoice number follows the financial year and says that it is an example", async () => {
  expect(sampleInvoiceNumber(" sv ", "2027-03-31")).toBe("SV/26-27/00001");
  expect(sampleInvoiceNumber("SV", "2027-04-01")).toBe("SV/27-28/00001");
  show("invoice");
  await retype("Number prefix", "ab");
  expect(screen.getByText(/^AB\/\d\d-\d\d\/00001$/).parentElement?.textContent).toContain("only an example");
});

test("the logo is uploaded, waited for, saved, and can be removed", async () => {
  const user = userEvent.setup();
  const logo = { uploadId: "70000000-0000-4000-8000-000000000001", url: "/media/test/logo.png" };
  const done = Promise.withResolvers<typeof logo>();
  vi.mocked(api.uploadFile).mockReturnValue(done.promise);
  show("company");
  await user.upload(await screen.findByLabelText(/Add logo/), new File(["x"], "logo.png", { type: "image/png" }));
  await user.click(button("Save"));
  await screen.findByText(/The picture isn't uploaded yet/);
  expect(api.saveSetting).not.toHaveBeenCalled();
  expect(vi.mocked(api.uploadFile).mock.calls[0][1]).toBe("COMPANY_LOGO");

  done.resolve(logo);
  await screen.findByRole("img", { name: "The logo now" });
  vi.mocked(api.saveSetting).mockImplementationOnce(async (_, value) => ({
    value,
    updatedAt: NEWER,
    updatedBy: "Test Clerk",
    logoUrl: logo.url,
  }));
  await user.click(button("Save"));
  await waitFor(() => expect(screen.queryByText("Unsaved changes")).toBeNull());
  expect(vi.mocked(api.saveSetting).mock.calls[0][1]).toMatchObject({ logoUploadId: logo.uploadId });
  await user.click(button("Remove logo"));
  await user.click(button("Save"));
  await waitFor(() => expect(api.saveSetting).toHaveBeenCalledTimes(2));
  expect(vi.mocked(api.saveSetting).mock.calls[1].slice(1)).toEqual([
    expect.objectContaining({ logoUploadId: null }),
    NEWER,
  ]);
});

test("company: a blank GSTIN is allowed and explained, half a bank is not", () => {
  const form = {
    legalName: "Test",
    gstin: " ",
    pan: "",
    stateCode: "27",
    address: { line1: "1 Test Road", line2: "", city: "Pune", pincode: "411001" },
    phone: "9000000301",
    whatsapp: "9000000301",
    email: "company@example.com",
    bank: { name: "", accountNumber: "", ifsc: "", branch: "" },
    logo: null,
  };
  const wrong = (change: Partial<typeof form>) => [
    ...new Set(
      settingsSchemas.company.safeParse({ ...form, ...change }).error?.issues.map(({ path }) => path.join(".")),
    ),
  ];
  expect(settingsSchemas.company.parse(form)).toMatchObject({ gstin: null, bank: null, logoUploadId: null });
  expect(wrong({ bank: { ...form.bank, name: "Test Bank" } })).toEqual([
    "bank.accountNumber",
    "bank.ifsc",
    "bank.branch",
  ]);
  expect(wrong({ gstin: "27AAPFU0939F1ZV", pan: "AAPFU0938F", stateCode: "24" })).toEqual(["pan", "stateCode"]);
});

test("a value from an older version with missing parts opens all the same", async () => {
  const older = { value: {}, updatedAt: null, updatedBy: null };
  const keys = Object.keys(settingsSchemas);
  vi.mocked(api.getSettings).mockResolvedValue({
    ...Object.fromEntries(keys.map((key) => [key, older])),
    logoUrl: null,
  } as unknown as api.AllSettings);
  for (const key of keys) {
    show(key);
    await screen.findByText("Nobody has changed these starting values yet.");
    if (key === "company") expect(screen.getByText(/no order can be dispatched/)).toBeTruthy();
    cleanup();
  }
});

test("the address of a section that is gone opens the first one", async () => {
  show("notifications");
  await screen.findByRole("heading", { name: "Company" });
  expect(screen.getByRole("link", { name: "Company" }).getAttribute("aria-current")).toBe("page");
  expect(recordHref({ type: "settings", openId: "orders", label: "orders" } as never)).toContain("section=orders");
});

test("without the right nothing is asked for", async () => {
  vi.mocked(api.getMe).mockResolvedValue(signedIn(["activity.view"]));
  show("company");
  await screen.findByText(/don't have access/);
  expect(api.getSettings).not.toHaveBeenCalled();
});
