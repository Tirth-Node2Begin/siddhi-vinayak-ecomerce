// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Loader } from "@/components/ui/loader";
import { Menu, MenuItem } from "@/components/ui/menu";
import { SuccessButton } from "@/components/ui/success-button";
import { Tooltip } from "@/components/ui/tooltip";

// jsdom has none, and menus and tooltips need one
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test("a busy button can't be pressed and keeps the focus", async () => {
  const user = userEvent.setup();
  const onClick = vi.fn();
  const onSubmit = vi.fn();
  render(
    <form onSubmit={onSubmit}>
      <Button type="submit" loading onClick={onClick}>
        Save
      </Button>
    </form>,
  );
  const button = screen.getByRole("button", { name: "Save" });
  await user.click(button);
  await user.keyboard("{Enter}");
  expect(document.activeElement).toBe(button);
  expect(onClick).not.toHaveBeenCalled();
  expect(onSubmit).not.toHaveBeenCalled();
});

test("a button that is off says why when a finger presses it", async () => {
  const onClick = vi.fn();
  render(
    <Tooltip label="Needs permission: Change prices">
      <Button aria-disabled onClick={onClick}>
        Change price
      </Button>
    </Tooltip>,
  );
  await userEvent.pointer({ keys: "[TouchA]", target: screen.getByRole("button") });
  expect((await screen.findByRole("tooltip")).textContent).toBe("Needs permission: Change prices");
  expect(onClick).not.toHaveBeenCalled();
});

test("the burst comes with the server's yes, not with the click", async () => {
  const button = (done: boolean) => (
    <SuccessButton done={done} doneLabel="Approved" onClick={() => {}}>
      Approve retailer
    </SuccessButton>
  );
  const chips = () => screen.getByRole("button").querySelectorAll(".bg-crm-action").length;

  const { rerender, unmount } = render(button(false));
  await userEvent.click(screen.getByRole("button", { name: "Approve retailer" }));
  expect(chips()).toBe(0);
  rerender(button(true));
  expect(screen.getByRole("button", { name: "Approved" })).toBeDefined();
  expect(chips()).toBe(12);

  unmount();
  render(button(true)); // it was already approved when the page opened
  expect(chips()).toBe(0);
});

test("the loader stays away for 400 ms", () => {
  vi.useFakeTimers();
  render(<Loader text="Preparing the invoice…" />);
  act(() => vi.advanceTimersByTime(399));
  expect(screen.getByRole("status").textContent).toBe("");
  act(() => vi.advanceTimersByTime(1));
  expect(screen.getByRole("status").textContent).toBe("Preparing the invoice…");
});

test("a dialog opened from a menu gives the focus back to the button of the menu", async () => {
  const user = userEvent.setup();
  function Row() {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Menu trigger={<Button>More</Button>}>
          <MenuItem onSelect={() => setOpen(true)}>Cancel order</MenuItem>
        </Menu>
        <ConfirmDialog
          open={open}
          onOpenChange={setOpen}
          title="Cancel this order?"
          description="Stock for 3 items will be put back."
          confirmLabel="Cancel order"
          danger
          onConfirm={() => {}}
        />
      </>
    );
  }
  render(
    <>
      {/* as in a browser, where the menu is still fading out when the dialog opens */}
      <style>{"[role=menu][data-state=closed] { animation-name: float-out }"}</style>
      <Row />
    </>,
  );
  await user.tab();
  await user.keyboard("{Enter}");
  await user.keyboard("{Enter}");
  await screen.findByRole("dialog", { name: "Cancel this order?" });
  expect(document.activeElement?.textContent).toBe("Go back"); // not the red button
  await user.keyboard("{Escape}");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(document.activeElement?.textContent).toBe("More");
});
