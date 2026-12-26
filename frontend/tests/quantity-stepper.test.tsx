// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { QuantityStepper } from "@/components/ui/quantity-stepper";

// jsdom has none, and the tooltip at the limit needs one
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
afterEach(cleanup);

function Stepper({ start }: { start: number }) {
  const [value, setValue] = useState(start);
  return (
    <QuantityStepper label="Quantity" value={value} onValueChange={setValue} max={12} limitText="Only 12 in stock" />
  );
}

function setup(start: number) {
  render(<Stepper start={start} />);
  const field = screen.getByRole<HTMLInputElement>("spinbutton", { name: "Quantity" });
  return {
    user: userEvent.setup(),
    field,
    value: () => Number(field.getAttribute("aria-valuenow")),
    less: screen.getByRole("button", { name: "One less" }),
    more: screen.getByRole("button", { name: "One more" }),
    message: () => screen.getByRole("status").textContent,
  };
}

test("stops at the stock and says why", async () => {
  const { user, value, more, message } = setup(11);
  await user.click(more);
  expect(value()).toBe(12);
  expect(more.getAttribute("aria-disabled")).toBe("true");
  expect(message()).toBe("");
  await user.click(more);
  expect(value()).toBe(12);
  expect(message()).toBe("Only 12 in stock");
});

test("stops at one", async () => {
  const { user, value, less } = setup(2);
  await user.click(less);
  expect(less.getAttribute("aria-disabled")).toBe("true");
  await user.click(less);
  expect(value()).toBe(1);
});

test("typed: too much becomes the maximum, nothing or zero keeps the last number", async () => {
  const { user, field, value, message } = setup(5);
  await user.clear(field);
  expect(field.value).toBe("");
  expect(value()).toBe(5);
  await user.tab();
  expect(field.value).toBe("5");

  await user.clear(field);
  await user.type(field, "0");
  await user.tab();
  expect(field.value).toBe("5");

  await user.clear(field);
  await user.type(field, "99");
  expect(field.value).toBe("12");
  expect(value()).toBe(12);
  expect(message()).toBe("Only 12 in stock");
});

test("only whole numbers: 1.2 is refused and doesn't become 12", async () => {
  const { user, field, value } = setup(5);
  await user.click(field);
  await user.paste("1.2");
  expect(field.value).toBe("5");
  await user.clear(field);
  await user.paste("7");
  expect(value()).toBe(7);
});

test("arrow keys", async () => {
  const { user, field, value } = setup(5);
  field.focus();
  await user.keyboard("{ArrowUp}{ArrowUp}{ArrowDown}");
  expect(value()).toBe(6);
});
