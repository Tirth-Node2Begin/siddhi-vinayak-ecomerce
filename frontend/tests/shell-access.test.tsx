// @vitest-environment jsdom
import { useQuery } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { Shell } from "@/components/crm/shell";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";
import type { PermissionKey } from "@/shared/permissions";

const address = vi.hoisted(() => ({ path: "/crm/retailers/", replace: vi.fn() }));
const router = vi.hoisted(() => ({ replace: address.replace }));
vi.mock("next/navigation", () => ({
  useSelectedLayoutSegment: () => address.path.split("/")[2] || null,
  usePathname: () => address.path,
  useRouter: () => router,
}));
vi.mock("nuqs/adapters/next/app", () => ({ NuqsAdapter: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/crm/sidebar", () => ({ Sidebar: () => <nav>Sidebar</nav> }));
vi.mock("@/components/crm/top-bar", () => ({ TopBar: () => <header>Top bar</header> }));
vi.mock("@/lib/crm-api", async (original) => ({ ...(await original<typeof api>()), getMe: vi.fn() }));

const signIn = (id: string, permissions: PermissionKey[], mustChangePassword = false) =>
  vi.mocked(api.getMe).mockResolvedValue({ id, name: id, role: "x", permissions, mustChangePassword });

const load = vi.fn<() => Promise<string>>();
const refuse = vi.fn(() => Promise.reject(new ApiError(403, { code: "FORBIDDEN" })));
function Screen({ asks }: { asks: boolean }) {
  const { data } = useQuery({ queryKey: qk.crm.retailer("1"), queryFn: load, staleTime: Infinity });
  useQuery({ queryKey: qk.crm.orders(), queryFn: refuse, enabled: asks, staleTime: Infinity });
  return <p>{data ?? "nothing"}</p>;
}

beforeEach(() => {
  address.path = "/crm/retailers/";
  signIn("s1", ["customers.view", "orders.view"]);
  load.mockResolvedValueOnce("private").mockReturnValue(new Promise(() => {}));
});
afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

test("a refusal means that a right is gone: what was loaded with it goes too", async () => {
  const { rerender } = render(
    <Shell>
      <Screen asks={false} />
    </Shell>,
  );
  await screen.findByText("private");
  signIn("s1", ["customers.view"]);
  refuse.mockImplementation(() => Promise.reject(new ApiError(403, { code: "FORBIDDEN" })));
  rerender(
    <Shell>
      <Screen asks />
    </Shell>,
  );
  await screen.findByText("nothing");
});

test("the right to manage staff is also the right to see them", async () => {
  signIn("s1", ["customers.view", "staff.manage"]);
  render(
    <Shell>
      <Screen asks={false} />
    </Shell>,
  );
  await screen.findByText("private");
  signIn("s1", ["customers.view"]);
  window.dispatchEvent(new Event("focus"));
  await screen.findByText("nothing");
});

test("another person logged in in a window beside this one: it is noticed when this window gets the focus", async () => {
  render(
    <Shell>
      <Screen asks={false} />
    </Shell>,
  );
  await screen.findByText("private");
  signIn("s2", ["customers.view", "orders.view"]);
  window.dispatchEvent(new Event("focus"));
  await waitFor(() => expect(screen.queryByText("private")).toBeNull());
});

test("a temporary password leads to the new one from everywhere, and that page itself opens", async () => {
  signIn("s1", ["customers.view", "dashboard.view"], true);
  const page = <Shell>the page</Shell>;
  const { rerender } = render(page);
  await waitFor(() => expect(address.replace).toHaveBeenCalledWith("/crm/account/"));
  expect(screen.queryByText("the page")).toBeNull();

  address.path = "/crm/account/";
  rerender(<Shell>the form</Shell>);
  await screen.findByText("the form");
  expect(screen.queryByRole("navigation")).toBeNull();
  expect(screen.queryByRole("banner")).toBeNull();
  expect(address.replace).toHaveBeenCalledTimes(1);
});

test("a role without the dashboard starts on its first page", async () => {
  address.path = "/crm/";
  signIn("s1", ["activity.view"]);
  render(<Shell>dashboard</Shell>);
  await waitFor(() => expect(address.replace).toHaveBeenCalledWith("/crm/activity/"));
  expect(screen.queryByText("dashboard")).toBeNull();
});
