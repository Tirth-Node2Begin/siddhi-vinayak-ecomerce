// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TopBar } from "@/components/crm/top-bar";

const dashboard = vi.hoisted(() => ({ attention: [] as unknown[] }));
vi.mock("@/hooks/use-permissions", () => ({
  useMe: () => ({ data: { name: "Kiran Demo", role: "Owner", permissions: ["dashboard.view"] } }),
}));
vi.mock("@/hooks/use-dashboard", () => ({
  useDashboard: () => ({ data: { attention: dashboard.attention, attentionTotal: dashboard.attention.length } }),
}));

beforeEach(() => {
  const since = new Date().toISOString();
  dashboard.attention = [{ kind: "PACK_ORDER", id: "1", title: "SV-000304", since }];
});
afterEach(cleanup);

const account = () => screen.getByRole("button", { name: /your account/ });
const dotOn = (button: HTMLElement) => button.querySelector(".bg-warning") !== null;

test("the dot is on the account until the bell is rolled out", async () => {
  const user = userEvent.setup();
  render(<TopBar dashboard={false} />);
  expect(account().getAttribute("aria-label")).toBe("Kiran Demo, your account: work is waiting");
  expect(dotOn(account())).toBe(true);

  await user.click(account());
  expect(dotOn(account())).toBe(false);
  expect(dotOn(screen.getByRole("button", { name: "Needs attention: work is waiting" }))).toBe(true);
  expect(screen.getByRole("link", { name: "Log out" })).toBeTruthy();

  await user.click(account());
  expect(dotOn(account())).toBe(true);
  expect(screen.queryByRole("link", { name: "Log out" })).toBeNull();
});

test("the bell and the theme switch keep the account open, a click elsewhere closes all", async () => {
  const user = userEvent.setup();
  render(<TopBar dashboard={false} />);
  await user.click(account());
  await user.click(screen.getByRole("switch", { name: "Dark theme" }));
  expect(screen.getByRole("link", { name: "Log out" })).toBeTruthy();

  await user.click(screen.getByRole("button", { name: /^Needs attention/ }));
  expect(screen.getByRole("link", { name: /SV-000304/ })).toBeTruthy();
  // the account's list closed, but the focus stays in the bell's list
  await new Promise((done) => setTimeout(done, 20));
  expect(screen.getByRole("dialog", { name: "Needs attention" }).contains(document.activeElement)).toBe(true);
  expect(dotOn(account())).toBe(false);

  await user.keyboard("{Escape}");
  expect(screen.queryByRole("link", { name: /SV-000304/ })).toBeNull();
  expect(screen.getByRole("link", { name: "Log out" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: /^Needs attention/ }));

  await user.click(document.body);
  expect(screen.queryByRole("link", { name: /SV-000304/ })).toBeNull();
  expect(screen.queryByRole("link", { name: "Log out" })).toBeNull();
  expect(dotOn(account())).toBe(true);
});

test("no dot when nothing waits", () => {
  dashboard.attention = [];
  render(<TopBar dashboard={false} />);
  expect(dotOn(account())).toBe(false);
});
