// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ChangePassword } from "@/app/crm/(app)/account/change-password";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import { signedIn } from "./vendor-example";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("@/components/ui/toaster", () => ({ toast, dismissSuccessToasts: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/crm/account/", useRouter: () => router }));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  changePassword: vi.fn(),
}));

const OLD = "synthetic old";
const NEW = "synthetic new";
const ME = signedIn(["activity.view", "orders.view"]);

let client: QueryClient;
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const button = (name: string) => screen.getByRole("button", { name });

async function open(forced: boolean) {
  vi.mocked(api.getMe).mockResolvedValue({ ...ME, mustChangePassword: forced });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <ChangePassword />
    </QueryClientProvider>,
  );
  await waitFor(() => expect(client.getQueryData(qk.crm.me())).toBeTruthy());
}

async function fill(user: ReturnType<typeof userEvent.setup>, values: Record<string, string>) {
  for (const [name, value] of Object.entries(values)) {
    await user.clear(field(name));
    await user.type(field(name), value);
  }
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.changePassword).mockResolvedValue(ME);
});
afterEach(cleanup);

test("a forced change saves once and leads to the first page this person may open", async () => {
  const user = userEvent.setup();
  let answer: (me: api.Me) => void = () => {};
  vi.mocked(api.changePassword).mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await open(true);
  await screen.findByRole("heading", { name: "Choose a new password" });
  expect(screen.getByText("Siddhi Vinayak")).toBeTruthy();
  expect(screen.getByText(ME.name)).toBeTruthy();
  expect(screen.getByRole("link", { name: "Log out" }).getAttribute("href")).toMatch(/^\/crm\/login\/?\?logout=1$/);
  expect(screen.queryByRole("link", { name: /Back to/ })).toBeNull();
  await fill(user, { "Temporary password": OLD, "New password": NEW, "New password again": NEW });
  await user.dblClick(button("Save and continue"));
  await user.click(button("Save and continue"));
  expect(api.changePassword).toHaveBeenCalledExactlyOnceWith(OLD, NEW);
  expect(router.replace).not.toHaveBeenCalled();

  // the shell sends everyone who must change it back here, so it has to know before the page changes
  router.replace.mockImplementation(() =>
    expect(client.getQueryData<api.Me>(qk.crm.me())?.mustChangePassword).toBe(false),
  );
  answer(ME);
  await waitFor(() => expect(router.replace).toHaveBeenCalledExactlyOnceWith("/crm/orders/"));
  expect(client.getMutationCache().getAll()).toHaveLength(0);
});

test("mistakes are shown at their fields, here and from the server", async () => {
  const user = userEvent.setup();
  await open(false);
  expect((await screen.findByRole("link", { name: /Back to/ })).getAttribute("href")).toMatch(/^\/crm\/orders\/?$/);
  await user.click(button("Change password"));
  expect(await screen.findAllByText("Fill in this field.")).toHaveLength(3);

  for (const [value, message] of [
    ["1234567", "Use at least 8 characters."],
    ["अ".repeat(25), /Use a shorter password/],
    [OLD, "Choose a password that is different from the current one."],
  ] as const) {
    await fill(user, { "Current password": OLD, "New password": value, "New password again": value });
    await user.click(button("Change password"));
    await screen.findByText(message);
  }
  await fill(user, { "New password": NEW, "New password again": `${NEW}x` });
  await user.click(button("Change password"));
  await screen.findByText("This is not the same as the new password.");
  expect(api.changePassword).not.toHaveBeenCalled();

  const wrong = "This is not your current password.";
  vi.mocked(api.changePassword).mockRejectedValueOnce(
    new ApiError(422, { code: "VALIDATION_FAILED", fields: { currentPassword: wrong } }),
  );
  await fill(user, { "New password again": NEW });
  await user.click(button("Change password"));
  await screen.findByText(wrong);
  await waitFor(() => expect(document.activeElement).toBe(field("Current password")));
  expect(field("New password").value).toBe(NEW);
  expect(router.replace).not.toHaveBeenCalled();
});

// an error there would vanish when the button is pressed, and the button would jump away from under the click
test("the repeated password isn't wrong before it is typed", async () => {
  const user = userEvent.setup();
  await open(false);
  await user.type(field("New password"), NEW);
  await user.click(field("New password again"));
  await user.type(field("New password again"), NEW);
  expect(field("New password again").getAttribute("aria-invalid")).toBeNull();
});

test("a lost answer says that the password may have been changed", async () => {
  const user = userEvent.setup();
  vi.mocked(api.changePassword).mockRejectedValue(new ApiError(0, { code: "NETWORK" }));
  await open(true);
  await fill(user, { "Temporary password": OLD, "New password": NEW, "New password again": NEW });
  vi.mocked(api.getMe).mockResolvedValue(ME); // it was changed
  await user.click(button("Save and continue"));
  expect((await screen.findByRole("alert")).textContent).toContain("may have been changed");
  // so the CRM opens without another try
  await screen.findByRole("heading", { name: "Change password" });
});

test("each password can be shown", async () => {
  const user = userEvent.setup();
  await open(false);
  expect(field("New password").type).toBe("password");
  await user.click(button("Show new password"));
  expect([field("New password").type, field("Current password").type]).toEqual(["text", "password"]);
  expect(button("Hide new password")).toBeTruthy();
});
