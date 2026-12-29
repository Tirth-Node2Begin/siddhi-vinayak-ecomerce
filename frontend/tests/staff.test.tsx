// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps, ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { StaffList } from "@/app/crm/(app)/staff/staff-list";
import { StaffView } from "@/app/crm/(app)/staff/view/staff-view";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { DEFAULT_ROLES, type PermissionKey } from "@/shared/permissions";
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
  getStaff: vi.fn(),
  getStaffMember: vi.fn(),
  getRoles: vi.fn(),
  getActivity: vi.fn(),
  createStaff: vi.fn(),
  updateStaff: vi.fn(),
  deactivateStaff: vi.fn(),
  reactivateStaff: vi.fn(),
  resetStaffPassword: vi.fn(),
}));

const SECRET = "synthetic-temporary";
const NEWER = "2026-12-29T07:00:00.000Z";
const role = (id: string, name: string, canAssign = true) =>
  ({ id, name, canAssign, isSystem: name === "Owner" }) as api.Role;
const CLERK = role("70000000-0000-4000-8000-000000000001", "Dispatch clerk");
const PACKER = role("70000000-0000-4000-8000-000000000002", "Packer");
const OWNER = role("70000000-0000-4000-8000-000000000003", "Owner", false);
const MEMBER: api.StaffMember = {
  id: "80000000-0000-4000-8000-000000000001",
  name: "Asha Test",
  email: "asha@example.com",
  mobile: "+919000000301",
  role: { id: CLERK.id, name: CLERK.name, isSystem: false },
  state: "ACTIVE",
  lockedUntil: null,
  mustChangePassword: false,
  lastLoginAt: null,
  canManage: true,
  createdAt: "2026-12-01T06:00:00.000Z",
  deactivatedAt: null,
  updatedAt: "2026-12-29T06:00:00.000Z",
};
const SAVED = { id: MEMBER.id, updatedAt: NEWER };

let client: QueryClient;
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const field = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const signIn = (permissions: readonly PermissionKey[]) => vi.mocked(api.getMe).mockResolvedValue(signedIn(permissions));
const serve = (items: api.StaffMember[]) =>
  vi.mocked(api.getStaff).mockResolvedValue({ items, page: 1, pageSize: 25, total: items.length });

function show(page: ReactNode, address: string) {
  history.replaceState(null, "", address);
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NuqsAdapter>{page}</NuqsAdapter>
    </QueryClientProvider>,
  );
}
const showList = (address = "/crm/staff/") => show(<StaffList />, address);
const showMember = (address = `/crm/staff/view/?id=${MEMBER.id}`) => show(<StaffView />, address);

async function chooseRole(user: ReturnType<typeof userEvent.setup>, name: string) {
  screen.getByRole("combobox", { name: "Role" }).focus();
  await user.keyboard("{Enter}");
  await user.click(await screen.findByRole("option", { name }));
}

function expectNoSecretLeft() {
  expect(document.body.textContent).not.toContain(SECRET);
  expect(
    JSON.stringify(
      client
        .getQueryCache()
        .getAll()
        .map(({ queryKey, state }) => [queryKey, state]),
    ),
  ).not.toContain(SECRET);
  expect(client.getMutationCache().getAll()).toHaveLength(0);
  expect(location.href + JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain(SECRET);
  expect(JSON.stringify([toast.success.mock.calls, toast.error.mock.calls])).not.toContain(SECRET);
}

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
  signIn(DEFAULT_ROLES.Owner);
  serve([MEMBER]);
  vi.mocked(api.getStaffMember).mockResolvedValue(MEMBER);
  vi.mocked(api.getRoles).mockResolvedValue([OWNER, CLERK, PACKER]);
  vi.mocked(api.getActivity).mockResolvedValue({ items: [], page: 1, pageSize: 5, total: 0, staff: [] });
  vi.mocked(api.updateStaff).mockResolvedValue(SAVED);
  vi.mocked(api.deactivateStaff).mockResolvedValue(SAVED);
  vi.mocked(api.createStaff).mockResolvedValue({ ...SAVED, temporaryPassword: SECRET });
  vi.mocked(api.resetStaffPassword).mockResolvedValue({ ...SAVED, temporaryPassword: SECRET });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("list: tells a locked, a deactivated and a temporary account apart, and filters by status and role", async () => {
  const user = userEvent.setup();
  serve([
    { ...MEMBER, id: "a", name: "Locked One", state: "LOCKED", lockedUntil: NEWER },
    { ...MEMBER, id: "b", name: "Gone One", state: "DEACTIVATED" },
    { ...MEMBER, id: "c", name: "New One", mustChangePassword: true },
  ]);
  showList(`/crm/staff/?q=one&roleId=${CLERK.id}&page=2`);
  const row = async (name: RegExp) => within(await screen.findByRole("row", { name }));
  expect((await row(/Locked One/)).getByText("Locked")).toBeTruthy();
  expect((await row(/Gone One/)).getByText("Deactivated")).toBeTruthy();
  const fresh = await row(/New One/);
  expect(fresh.getByText("Active") && fresh.getByText("Must change password")).toBeTruthy();
  expect(screen.getAllByText("Must change password")).toHaveLength(1);
  expect(api.getStaff).toHaveBeenLastCalledWith({ q: "one", state: null, roleId: CLERK.id, page: 2 });
  await screen.findByRole("button", { name: "Remove filter Role: Dispatch clerk" });

  await user.click(button(/^Filters/));
  screen.getByRole("combobox", { name: "Status" }).focus();
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("option", { name: "Locked" }));
  await waitFor(() =>
    expect(api.getStaff).toHaveBeenLastCalledWith({ q: "one", state: "LOCKED", roleId: CLERK.id, page: 1 }),
  );
});

test("without the right nothing is asked for", async () => {
  signIn(DEFAULT_ROLES.Manager);
  for (const open of [showList, showMember]) {
    open();
    await screen.findByText(/don't have access/);
    cleanup();
  }
  expect(api.getStaff).not.toHaveBeenCalled();
  expect(api.getStaffMember).not.toHaveBeenCalled();
  expect(api.getRoles).not.toHaveBeenCalled();
});

test("add: a taken email lands on its field, then the password is shown once and is gone after closing", async () => {
  const user = userEvent.setup();
  const taken = "Another staff member already uses this email.";
  vi.mocked(api.createStaff).mockRejectedValueOnce(
    new ApiError(409, { code: "CONFLICT", message: taken, fields: { email: taken } }),
  );
  showList();
  await user.click(await screen.findByRole("button", { name: "Add staff" }));
  const form = within(await screen.findByRole("dialog", { name: "Add staff" }));
  await user.click(form.getByRole("button", { name: "Add staff" }));
  await screen.findByText("Choose a role.");
  expect(api.createStaff).not.toHaveBeenCalled();

  await user.type(field("Name"), "Asha Test");
  await user.type(field("Email"), "Asha@Example.com");
  await chooseRole(user, "Packer");
  await user.click(form.getByRole("button", { name: "Add staff" }));
  await waitFor(() => expect(document.activeElement).toBe(field("Email")));
  await user.type(field("Email"), ".in");
  await user.dblClick(form.getByRole("button", { name: "Add staff" }));

  const dialog = within(await screen.findByRole("dialog", { name: "Temporary password for Asha Test" }));
  expect(dialog.getByText(SECRET)).toBeTruthy();
  expect(dialog.getByText(/shown only now/)).toBeTruthy();
  expect(api.createStaff).toHaveBeenCalledTimes(2);
  expect(api.createStaff).toHaveBeenLastCalledWith({
    ...{ name: "Asha Test", email: "asha@example.com.in", mobile: null, roleId: PACKER.id },
  });
  await user.click(dialog.getByRole("button", { name: "Copy password" }));
  await dialog.findByRole("button", { name: "Copied" });
  await user.click(dialog.getByRole("button", { name: "Done" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(button("Add staff")));
  expectNoSecretLeft();
});

test("add: only roles that may be given are offered, and a lost answer says what to do", async () => {
  const user = userEvent.setup();
  vi.mocked(api.createStaff).mockRejectedValue(new ApiError(0, { code: "NETWORK" }));
  showList();
  await user.click(await screen.findByRole("button", { name: "Add staff" }));
  await user.type(await screen.findByRole("textbox", { name: "Name" }), "Asha Test");
  await user.type(field("Email"), "asha@example.com");
  await chooseRole(user, "Dispatch clerk");
  screen.getByRole("combobox", { name: "Role" }).focus();
  await user.keyboard("{Enter}");
  expect(screen.queryByRole("option", { name: "Owner" })).toBeNull();
  await user.keyboard("{Escape}");
  await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Add staff" }));
  await screen.findByText(/may have been added already.*use Reset password/);
  expect(field("Name").value).toBe("Asha Test");
});

test("edit: sends only what changed, asks before a new role, and never offers the email", async () => {
  const user = userEvent.setup();
  showMember();
  await user.click(await screen.findByRole("button", { name: "Edit" }));
  await screen.findByRole("dialog", { name: "Edit Asha Test" });
  expect(screen.queryByRole("textbox", { name: "Email" })).toBeNull();
  await user.clear(field("Mobile number"));
  await user.click(button("Save changes"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.updateStaff).toHaveBeenLastCalledWith(MEMBER.id, { updatedAt: MEMBER.updatedAt, mobile: null });

  await user.click(button("Edit"));
  await chooseRole(user, "Packer");
  await user.click(button("Save changes"));
  await user.click(await screen.findByRole("button", { name: "Change role" }));
  await waitFor(() =>
    expect(api.updateStaff).toHaveBeenLastCalledWith(MEMBER.id, { updatedAt: MEMBER.updatedAt, roleId: PACKER.id }),
  );
  expect(api.updateStaff).toHaveBeenCalledTimes(2);
});

test("page: a stronger person can't be changed, and nobody deactivates or resets themselves", async () => {
  vi.mocked(api.getStaffMember).mockResolvedValueOnce({ ...MEMBER, canManage: false });
  showMember();
  await screen.findByText(/permissions you don't have/);
  for (const name of ["Edit", "Deactivate", "Reset password"])
    expect(screen.queryByRole("button", { name })).toBeNull();
  cleanup();

  vi.mocked(api.getMe).mockResolvedValue({ ...signedIn(DEFAULT_ROLES.Owner), id: MEMBER.id });
  showMember();
  await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
  await screen.findByText("You can't change your own role.");
  expect(screen.queryByRole("combobox", { name: "Role" })).toBeNull();
  for (const name of ["Deactivate", "Reset password"]) expect(screen.queryByText(name)).toBeNull();
});

test("page: deactivating asks first, and someone else may have been faster", async () => {
  const user = userEvent.setup();
  vi.mocked(api.deactivateStaff)
    .mockRejectedValueOnce(new ApiError(500, { requestId: "ref-1" }))
    .mockRejectedValueOnce(
      new ApiError(409, { code: "INVALID_STATUS_TRANSITION", message: "This account is already deactivated." }),
    );
  showMember();
  await user.click(await screen.findByRole("button", { name: "Deactivate" }));
  expect(api.deactivateStaff).not.toHaveBeenCalled();
  const dialog = within(await screen.findByRole("dialog", { name: "Deactivate Asha Test?" }));
  await user.click(dialog.getByRole("button", { name: "Deactivate" }));
  expect((await dialog.findByRole("alert")).textContent).toContain("ref-1");
  vi.mocked(api.getStaffMember).mockResolvedValue({ ...MEMBER, state: "DEACTIVATED" });
  await user.click(dialog.getByRole("button", { name: "Deactivate" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await screen.findByRole("button", { name: "Reactivate" });
});

test("page: a reset shows the new password once", async () => {
  const user = userEvent.setup();
  vi.mocked(api.resetStaffPassword).mockRejectedValueOnce(new ApiError(0, { code: "NETWORK" }));
  showMember();
  await user.click(await screen.findByRole("button", { name: "Reset password" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Reset the password of Asha Test?" }));
  await user.click(dialog.getByRole("button", { name: "Reset password" }));
  await dialog.findByText(/Reset it again/);
  await user.click(dialog.getByRole("button", { name: "Reset password" }));
  await screen.findByRole("dialog", { name: "Temporary password for Asha Test" });
  expect(screen.getByText(SECRET)).toBeTruthy();
  await user.keyboard("{Escape}");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(button("Reset password")));
  expectNoSecretLeft();
});
