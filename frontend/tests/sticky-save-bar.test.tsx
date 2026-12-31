// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, test, vi } from "vitest";
import { StickySaveBar } from "@/components/crm/sticky-save-bar";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem } from "@/components/ui/menu";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
afterEach(cleanup);

test("a link in a menu: the menu closes, the question comes, and only Leave page leaves", async () => {
  const user = userEvent.setup();
  render(
    <>
      <Menu trigger={<Button>Profile</Button>}>
        <MenuItem asChild>
          <a href="/elsewhere/">Elsewhere</a>
        </MenuItem>
      </Menu>
      <StickySaveBar saveLabel="Save" saving={false} onDiscard={() => {}} />
    </>,
  );
  const choose = async () => {
    await user.click(screen.getByRole("button", { name: "Profile" }));
    await user.click(screen.getByRole("menuitem", { name: "Elsewhere" }));
  };

  await choose();
  expect(screen.queryByRole("menu")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Stay here" }));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(push).not.toHaveBeenCalled();

  await choose();
  await user.click(screen.getByRole("button", { name: "Leave page" }));
  expect(push).toHaveBeenCalledWith("/elsewhere/");
});
