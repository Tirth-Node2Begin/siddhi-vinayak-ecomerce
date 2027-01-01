// @vitest-environment jsdom
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { LoginForm, nextPage } from "@/app/crm/login/login-form";
import { usePermissions } from "@/hooks/use-permissions";
import { api, ApiError } from "@/lib/api-client";
import { photoUrl } from "@/lib/crm-api";
import { qk } from "@/lib/query-keys";

const answer = vi.fn<(address: string, init?: RequestInit) => [status: number, body: unknown]>();
beforeEach(() => {
  vi.stubGlobal("fetch", async (address: string, init?: RequestInit) => {
    const [status, body] = answer(address, init);
    return new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
  });
});
afterEach(() => {
  cleanup();
  answer.mockReset();
  vi.unstubAllGlobals();
});

test("an error of the API keeps everything the screen needs to explain it", async () => {
  answer.mockReturnValue([
    422,
    { error: { code: "VALIDATION_FAILED", message: "No.", fields: { sku: "x" }, requestId: "r" } },
  ]);
  await expect(api("PATCH", "/x", { body: {} })).rejects.toMatchObject({
    status: 422,
    code: "VALIDATION_FAILED",
    fields: { sku: "x" },
    requestId: "r",
  });
  answer.mockReturnValue([502, "<html>Bad gateway</html>"]);
  await expect(api("GET", "/x")).rejects.toMatchObject({ status: 502, code: "INTERNAL" });
  vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
  await expect(api("GET", "/x")).rejects.toMatchObject({ status: 0, code: "NETWORK" });
});

test("empty filters are left out of the address, the key of a retry is sent", async () => {
  answer.mockReturnValue([200, {}]);
  await api("GET", "/crm/products", { query: { q: "a&b", state: null, category: "", page: 2 } });
  expect(answer.mock.lastCall?.[0]).toBe("/api/v1/crm/products?q=a%26b&page=2");
  await api("POST", "/crm/products", { body: { a: 1 }, idempotencyKey: "key" });
  expect(answer.mock.lastCall?.[1]?.headers).toEqual({ "Content-Type": "application/json", "Idempotency-Key": "key" });
});

test("only a page of the CRM can follow the login", () => {
  expect(nextPage("?next=%2Fcrm%2Fproducts%2F%3Fq%3Dtsl")).toBe("/crm/products/?q=tsl");
  for (const next of [
    "",
    "//evil.example",
    "https://evil.example",
    "/\\evil.example",
    "/crm/login/",
    "javascript:alert(1)",
  ]) {
    expect(nextPage(`?next=${encodeURIComponent(next)}`), next).toBe("/crm/");
  }
});

test("a wrong password is said on the page, and the fields can be used again", async () => {
  answer.mockReturnValue([401, { error: { code: "UNAUTHENTICATED", message: "Email or password is wrong." } }]);
  const user = userEvent.setup();
  render(<LoginForm />);
  await user.type(screen.getByLabelText("Email"), "a@example.com");
  await user.type(screen.getByLabelText("Password"), "wrong");
  await user.click(screen.getByRole("button", { name: "Log in" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Email or password is wrong.");
  expect(JSON.parse(String(answer.mock.lastCall?.[1]?.body))).toEqual({ email: "a@example.com", password: "wrong" });
});

test("another person in this browser: nothing that was loaded for the first one stays", async () => {
  const me = (id: string, permissions: string[]) => ({
    id,
    name: id,
    role: "x",
    permissions,
    mustChangePassword: false,
  });
  let now = me("accounts", ["cost_price.view", "catalog.view"]);
  answer.mockImplementation(() => [200, now]);
  const client = new QueryClient();
  const loaded = vi.fn(async () => `cost for ${now.id}`);
  function Screen() {
    const { can } = usePermissions();
    const { data } = useQuery({ queryKey: qk.crm.product("1"), queryFn: loaded, staleTime: Infinity });
    return <p>{`${data} ${can("cost_price.view")}`}</p>;
  }
  render(
    <QueryClientProvider client={client}>
      <Screen />
    </QueryClientProvider>,
  );
  await screen.findByText("cost for accounts true");
  client.setQueryData(qk.crm.product("2"), "cost for accounts");

  // the same person again: nothing is loaded twice, whatever the order of the permissions
  now = me("accounts", ["catalog.view", "cost_price.view"]);
  await act(() => client.refetchQueries({ queryKey: qk.crm.me() }));
  expect(loaded).toHaveBeenCalledTimes(1);

  // another right that has nothing to do with looking: loaded again, but the page (and what is typed in it) stays
  now = me("accounts", ["catalog.view", "cost_price.view", "orders.cancel"]);
  await act(() => client.refetchQueries({ queryKey: qk.crm.me() }));
  await waitFor(() => expect(loaded).toHaveBeenCalledTimes(2));
  expect(client.getQueryData(qk.crm.product("2"))).toBe("cost for accounts");

  // the same person may see less: what was loaded before goes
  now = me("accounts", ["catalog.view"]);
  await act(() => client.refetchQueries({ queryKey: qk.crm.me() }));
  await waitFor(() => expect(client.getQueryData(qk.crm.product("2"))).toBeUndefined());
  client.setQueryData(qk.crm.product("2"), "cost for accounts");

  now = me("sales", ["catalog.view"]);
  await act(() => client.refetchQueries({ queryKey: qk.crm.me() }));
  await screen.findByText("cost for sales false");
  await waitFor(() => expect(client.getQueryData(qk.crm.product("2"))).toBeUndefined());
});

test("a photo has four files", () => {
  expect(photoUrl("/media/product-image/2026/12/a.webp", 320)).toBe("/media/product-image/2026/12/a-320.webp");
  expect(new ApiError(500).message).toContain("Something went wrong");
});
