// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsAdapter } from "nuqs/adapters/react";
import type { ComponentProps, ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RolesList } from "@/app/crm/(app)/roles/roles-list";
import { RoleView } from "@/app/crm/(app)/roles/view/role-view";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { DEFAULT_ROLES, type PermissionKey } from "@/shared/permissions";
import { signedIn } from "./vendor-example";

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("@/components/ui/toaster", () => ({ toast, dismissSuccessToasts: vi.fn() }));
vi.mock("next/link", () => ({ default: (props: ComponentProps<"a">) => <a {...props} /> }));
vi.mock("next/navigation", () => ({
  usePathname: () => location.pathname,
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(location.search),
}));
vi.mock("@/lib/crm-api", async (original) => ({
  ...(await original<typeof api>()),
  getMe: vi.fn(),
  getRoles: vi.fn(),
  getRole: vi.fn(),
  createRole: vi.fn(),
  updateRole: vi.fn(),
  deleteRole: vi.fn(),
}));

const CLERK: api.Role = {
  id: "70000000-0000-4000-8000-000000000001",
  version: 3,
  name: "Dispatch clerk",
  description: "Sends orders",
  isSystem: false,
  permissionKeys: ["orders.view", "orders.update_status"],
  staffCount: 3,
  activeStaffCount: 2,
  canAssign: true,
  canEdit: true,
  updatedAt: "2026-12-29T06:00:00.000Z",
};
const OWNER: api.Role = {
  ...CLERK,
  id: "70000000-0000-4000-8000-000000000002",
  name: "Owner",
  description: null,
  isSystem: true,
  permissionKeys: DEFAULT_ROLES.Owner,
  canEdit: false,
};
const SPARE: api.Role = {
  ...CLERK,
  id: "70000000-0000-4000-8000-000000000003",
  name: "Spare",
  staffCount: 0,
  activeStaffCount: 0,
};

const signIn = (permissions: readonly PermissionKey[]) => vi.mocked(api.getMe).mockResolvedValue(signedIn(permissions));
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const box = (name: string) => screen.getByRole("checkbox", { name });
const isOn = (name: string) => box(name).getAttribute("aria-checked") === "true";
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);

function show(page: ReactNode, address: string) {
  history.replaceState(null, "", address);
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NuqsAdapter>{page}</NuqsAdapter>
    </QueryClientProvider>,
  );
}
const showList = (address = "/crm/roles/") => show(<RolesList />, address);
function showRole(role: api.Role) {
  vi.mocked(api.getRole).mockResolvedValue(role);
  return show(<RoleView />, `/crm/roles/view/?id=${role.id}`);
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
  signIn(DEFAULT_ROLES.Owner);
  vi.mocked(api.getRoles).mockResolvedValue([OWNER, CLERK, SPARE]);
  vi.mocked(api.createRole).mockResolvedValue({ id: "r2", version: 1 });
  vi.mocked(api.updateRole).mockResolvedValue({ id: CLERK.id, version: 4 });
  vi.mocked(api.deleteRole).mockResolvedValue({ id: SPARE.id });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test("list: the search and the filter work on the complete list", async () => {
  showList("/crm/roles/?q=cancel");
  const link = await screen.findByRole("link", { name: /Owner/ }); // by what it allows
  expect(link.getAttribute("href")).toBe(`/crm/roles/view/?id=${OWNER.id}`);
  expect(link.textContent).toContain("Locked");
  expect(screen.queryByRole("link", { name: /Dispatch clerk/ })).toBeNull();
  cleanup();

  showList("/crm/roles/?staff=none");
  await screen.findByRole("link", { name: /Spare/ });
  expect(screen.queryByRole("link", { name: /Owner|Dispatch/ })).toBeNull();
  cleanup();

  showList("/crm/roles/?q=zzz");
  await userEvent.click(await screen.findByRole("button", { name: "Clear search and filters" }));
  await screen.findByRole("link", { name: /Dispatch clerk/ });
  expect(
    screen.getByRole("row", { name: /Dispatch clerk.*2 of 17 permissions.*2 active\s*1 deactivated/ }),
  ).toBeTruthy();
});

test("without staff.manage nothing is asked for", async () => {
  signIn(DEFAULT_ROLES.Manager);
  showList();
  await screen.findByText(/don't have access/);
  cleanup();
  showRole(CLERK);
  await screen.findByText(/don't have access/);
  expect(api.getRoles).not.toHaveBeenCalled();
  expect(api.getRole).not.toHaveBeenCalled();
});

test("add: it needs a permission, and a taken name lands on its field", async () => {
  const user = userEvent.setup();
  const taken = "Another role already has this name.";
  vi.mocked(api.createRole).mockRejectedValueOnce(
    new ApiError(409, { code: "CONFLICT", message: taken, fields: { name: taken } }),
  );
  showList();
  await user.click(await screen.findByRole("button", { name: "Add role" }));
  const dialog = within(await screen.findByRole("dialog", { name: "Add role" }));
  await user.type(field("Name"), " Packer ");
  await user.click(dialog.getByRole("button", { name: "Add role" }));
  await screen.findByText("Choose at least one permission.");
  expect(api.createRole).not.toHaveBeenCalled();

  // ticked in another order than the list has
  await user.click(box("Cancel orders"));
  await user.click(box("View orders"));
  await user.click(dialog.getByRole("button", { name: "Add role" }));
  await screen.findByText(taken, { selector: "[id$=-error]" });
  await user.type(field("Name"), "2");
  await user.click(dialog.getByRole("button", { name: "Add role" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(vi.mocked(api.createRole).mock.lastCall?.[0]).toEqual({
    name: "Packer 2",
    description: null,
    permissionKeys: ["orders.view", "orders.cancel"],
  });
});

test("the Owner role is locked and says why", async () => {
  showRole(OWNER);
  await screen.findByText(/Nobody can change the Owner role/);
  expect(screen.getByText("Locked")).toBeTruthy();
  expect(screen.getByText("Manage staff and roles")).toBeTruthy();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete role" })).toBeNull();
});

test("the own role and a stronger one are locked for a delegated admin", async () => {
  signIn(["staff.manage", "orders.view"]);
  showRole({ ...CLERK, canEdit: false });
  await screen.findByText(/You have this role yourself/);
  cleanup();
  showRole({ ...CLERK, canEdit: false, canAssign: false });
  await screen.findByText(/has permissions you don't have/);
});

test("permissions the person doesn't have are off, with the reason", async () => {
  signIn(["staff.manage", "orders.view", "orders.update_status"]);
  showRole(CLERK);
  await screen.findByRole("checkbox", { name: "View orders" });
  const cancel = box("Cancel orders") as HTMLButtonElement;
  expect(cancel.disabled).toBe(true);
  const reason = document.getElementById(cancel.getAttribute("aria-describedby")!)!;
  expect(reason.textContent).toContain("you don't have it yourself");
  expect((box("Manage staff and roles") as HTMLButtonElement).disabled).toBe(false);
});

test("before saving it lists what is added and removed and how many people it touches", async () => {
  const user = userEvent.setup();
  showRole(CLERK);
  await user.click(await screen.findByRole("checkbox", { name: "Cancel orders" }));
  await user.click(box("Move orders to the next step and add delivery details"));
  await user.click(button("Save role"));
  const dialog = within(await screen.findByRole("dialog", { name: "Change what Dispatch clerk can do?" }));
  expect(dialog.getByText(/^2 active staff members have this role/)).toBeTruthy();
  expect(
    within(dialog.getByRole("region", { name: "Added" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual(["Cancel orders"]);
  expect(
    within(dialog.getByRole("region", { name: "Removed" }))
      .getAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual(["Move orders to the next step and add delivery details"]);
  expect(api.updateRole).not.toHaveBeenCalled();

  const permissionKeys: PermissionKey[] = ["orders.view", "orders.cancel"];
  vi.mocked(api.getRole).mockResolvedValue({ ...CLERK, version: 4, permissionKeys });
  await user.click(dialog.getByRole("button", { name: "Save role" }));
  await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Dispatch clerk saved."));
  expect(api.updateRole).toHaveBeenCalledExactlyOnceWith(CLERK.id, { version: 3, permissionKeys });
  await waitFor(() => expect(screen.queryByText("Unsaved changes")).toBeNull());
  expect(isOn("Cancel orders")).toBe(true);

  // only the name: nothing to confirm, and the new version is used
  await user.type(field("Name"), " 2");
  await user.click(button("Save role"));
  await waitFor(() =>
    expect(api.updateRole).toHaveBeenLastCalledWith(CLERK.id, { version: 4, name: "Dispatch clerk 2" }),
  );
});

test("a version conflict keeps the ticks until the latest version is loaded", async () => {
  const user = userEvent.setup();
  showRole(CLERK);
  vi.mocked(api.updateRole).mockRejectedValue(new ApiError(409, { code: "VERSION_CONFLICT", message: "Changed." }));
  await user.click(await screen.findByRole("checkbox", { name: "Cancel orders" }));
  await user.click(button("Save role"));
  await user.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Save role" }));
  await screen.findByText(/Someone else changed this role/);
  expect(isOn("Cancel orders")).toBe(true);
  expect(screen.getByText("Unsaved changes")).toBeTruthy();

  vi.mocked(api.getRole).mockResolvedValue({ ...CLERK, version: 9, permissionKeys: ["orders.view", "catalog.view"] });
  await user.click(button("Load the latest version"));
  await waitFor(() => expect(isOn("View products and stock")).toBe(true));
  expect(isOn("Cancel orders")).toBe(false);
  expect(screen.queryByText("Unsaved changes")).toBeNull();
});

test("delete: refused with an explanation while somebody has it, otherwise it asks first", async () => {
  const user = userEvent.setup();
  showRole(CLERK);
  await user.click(await screen.findByRole("button", { name: "Delete role" }));
  await screen.findByText(/^3 staff members still have this role/);
  expect(screen.getByRole("link", { name: "Show who has it" }).getAttribute("href")).toBe(
    `/crm/staff/?roleId=${CLERK.id}`,
  );
  expect(api.deleteRole).not.toHaveBeenCalled();
  cleanup();

  showRole(SPARE);
  await user.click(await screen.findByRole("button", { name: "Delete role" }));
  await user.click(
    within(await screen.findByRole("dialog", { name: "Delete Spare?" })).getByRole("button", { name: "Delete role" }),
  );
  await waitFor(() => expect(router.replace).toHaveBeenCalledOnce());
  expect(router.replace.mock.lastCall?.[0]).toMatch(/^\/crm\/roles\//);
  expect(api.deleteRole).toHaveBeenCalledExactlyOnceWith(SPARE.id);
});
