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

vi.mock("next/navigation", () => ({ useSelectedLayoutSegment: () => "retailers" }));
vi.mock("nuqs/adapters/next/app", () => ({ NuqsAdapter: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/crm/sidebar", () => ({ Sidebar: () => null }));
vi.mock("@/components/crm/top-bar", () => ({ TopBar: () => null }));
vi.mock("@/lib/crm-api", async (original) => ({ ...(await original<typeof api>()), getMe: vi.fn() }));

const signIn = (id: string, permissions: PermissionKey[]) =>
  vi.mocked(api.getMe).mockResolvedValue({ id, name: id, role: "x", permissions, mustChangePassword: false });

const load = vi.fn<() => Promise<string>>();
const refuse = vi.fn(() => Promise.reject(new ApiError(403, { code: "FORBIDDEN" })));
function Screen({ asks }: { asks: boolean }) {
  const { data } = useQuery({ queryKey: qk.crm.retailer("1"), queryFn: load, staleTime: Infinity });
  useQuery({ queryKey: qk.crm.orders(), queryFn: refuse, enabled: asks, staleTime: Infinity });
  return <p>{data ?? "nothing"}</p>;
}

beforeEach(() => {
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
