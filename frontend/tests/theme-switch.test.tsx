// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { ThemeSwitch } from "@/components/crm/theme-switch";
import { themeScript } from "@/lib/crm-theme";

const page = document.documentElement;
const isDark = () => page.classList.contains("dark");

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.clear();
  page.className = "";
});

function nextVisit() {
  page.className = "";
  new Function(themeScript)();
}

test("the choice is still there on the next visit", async () => {
  const user = userEvent.setup();
  nextVisit();
  expect(isDark()).toBe(false); // light until someone chooses

  render(<ThemeSwitch />);
  const toggle = screen.getByRole("switch", { name: "Dark theme" });
  await user.click(toggle);
  expect(isDark()).toBe(true);
  await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("true"));
  nextVisit();
  expect(isDark()).toBe(true);

  await user.click(toggle);
  expect(isDark()).toBe(false);
  await waitFor(() => expect(toggle.getAttribute("aria-checked")).toBe("false"));
  nextVisit();
  expect(isDark()).toBe(false);
});

test("without storage the theme still changes", async () => {
  const refuse = () => {
    throw new DOMException("Storage is off", "SecurityError");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
  nextVisit();
  render(<ThemeSwitch />);
  await userEvent.click(screen.getByRole("switch"));
  expect(isDark()).toBe(true);
});
