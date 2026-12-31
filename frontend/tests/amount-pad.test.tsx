// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { AmountPad, cleanAmount } from "@/components/ui/amount-pad";

afterEach(cleanup);

function Pad() {
  const [paise, setPaise] = useState(0);
  return (
    <>
      <AmountPad aria-label="Amount received" value={paise} onValueChange={setPaise} max={12_480_00} />
      <p data-testid="paise">{paise}</p>
      <button onClick={() => setPaise(0)}>Clear</button>
    </>
  );
}

function setup() {
  render(<Pad />);
  const user = userEvent.setup();
  return {
    user,
    field: screen.getByRole<HTMLInputElement>("textbox", { name: "Amount received" }),
    paise: () => Number(screen.getByTestId("paise").textContent),
    message: () => screen.getByRole("status").textContent,
    async press(...names: string[]) {
      for (const name of names) await user.click(screen.getByRole("button", { name }));
    },
  };
}

test("what counts as an amount", () => {
  const amounts = { "": "", "7": "7", "007": "7", "0": "0", ".5": "0.5", "12.": "12.", "₹1,248.5": "1248.5" };
  for (const [typed, plain] of Object.entries(amounts)) expect(cleanAmount(typed), typed).toBe(plain);
  for (const typed of ["12.345", "1.2.3", "12a", "-5", "1e3"]) expect(cleanAmount(typed), typed).toBeNull();
});

test("keypad: Indian grouping, two decimals at most, the value in paise", async () => {
  const { field, paise, press } = setup();
  await press("1", "2", "4", "8", "Point", "5", "0", "9");
  expect(field.value).toBe("₹1,248.50");
  expect(paise()).toBe(124850);

  const back = "Delete the last digit";
  await press(back, back);
  expect(field.value).toBe("₹1,248.");
  await press(back, back, back, back, back, back);
  expect(field.value).toBe("");
  expect(paise()).toBe(0);
});

test("more than the maximum is refused with a message, until the amount changes", async () => {
  const { field, paise, press, message } = setup();
  await press("1", "2", "4", "8", "0");
  expect(message()).toBe("");
  await press("1");
  expect(field.value).toBe("₹12,480");
  expect(paise()).toBe(12_480_00);
  expect(message()).toBe("At most ₹12,480.00");
  await press("Delete the last digit");
  expect(message()).toBe("");

  await press("9", "9");
  expect(message()).toBe("At most ₹12,480.00");
  await press("Clear");
  expect(message()).toBe("");
  expect(field.value).toBe("");
});

test("Full amount", async () => {
  const { field, paise, press } = setup();
  await press("Full amount ₹12,480.00");
  expect(field.value).toBe("₹12,480");
  expect(paise()).toBe(12_480_00);
});

test("keyboard: letters are ignored and the caret stays between the same digits", async () => {
  const { user, field, paise } = setup();
  await user.type(field, "2x34");
  expect(field.value).toBe("₹234");
  await user.keyboard("{ArrowLeft}{ArrowLeft}1");
  expect(field.value).toBe("₹2,134");
  expect(field.selectionStart).toBe("₹2,1".length);
  expect(paise()).toBe(213400);
  await user.keyboard("{Home}1");
  expect(field.value).toBe("₹12,134");
  expect(field.selectionStart).toBe("₹1".length);
});

test("keyboard: digits typed in front stay in order, Backspace and Delete get past a comma", async () => {
  const { user, field } = setup();
  await user.type(field, "345");
  await user.keyboard("{Home}12");
  expect(field.value).toBe("₹12,345");

  await user.keyboard("{ArrowRight}{Backspace}{Backspace}");
  expect(field.value).toBe("₹1,345");
  await user.keyboard("{Delete}{Delete}");
  expect(field.value).toBe("₹145");
});

test("a copied amount can be pasted", async () => {
  const { user, field, paise } = setup();
  await user.click(field);
  await user.paste("₹1,248.50");
  expect(field.value).toBe("₹1,248.50");
  expect(paise()).toBe(124850);
});
