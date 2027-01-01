// @vitest-environment jsdom
import { zodResolver } from "@hookform/resolvers/zod";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Controller, useForm } from "react-hook-form";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FormDialog } from "@/components/crm/form-dialog";
import { ImageField } from "@/components/crm/image-field";
import { NameSlugFields } from "@/components/crm/name-slug-fields";
import { ApiError } from "@/lib/api-client";
import * as api from "@/lib/crm-api";
import { categorySchema, type CategoryForm, type CategoryValues } from "@/shared/schemas/catalogue";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/crm-api", async (original) => ({ ...(await original<typeof api>()), uploadFile: vi.fn() }));

const EMPTY: CategoryForm = { name: "", slug: "", parentId: "", description: "", image: null, sortOrder: "0" };

const client = new QueryClient();
const onSave = vi.fn<(values: CategoryValues) => Promise<void>>();
const onClose = vi.fn();
const onReload = vi.fn(async () => {});

function Form() {
  const methods = useForm<CategoryForm, unknown, CategoryValues>({
    resolver: zodResolver(categorySchema),
    defaultValues: EMPTY,
  });
  return (
    <FormDialog
      title="Add category"
      saveLabel="Save"
      methods={methods}
      onSave={onSave}
      onClose={onClose}
      onReload={onReload}
      names={{ imageUploadId: "image" }}
    >
      {(upload) => (
        <>
          <NameSlugFields isNew savedSlug="" noun="category" maxSlug={100} />
          <Controller
            name="image"
            render={({ field, fieldState }) => (
              <ImageField
                {...upload}
                label="Photo"
                purpose="CATEGORY_IMAGE"
                value={field.value}
                onChange={field.onChange}
                error={fieldState.error?.message}
              />
            )}
          />
        </>
      )}
    </FormDialog>
  );
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const name = () => screen.getByRole<HTMLInputElement>("textbox", { name: "Name" });
const png = (size = 10) => new File([new Uint8Array(size)], "photo.png", { type: "image/png" });

beforeEach(() => {
  vi.resetAllMocks();
  URL.createObjectURL = () => "blob:preview";
  URL.revokeObjectURL = () => {};
  render(
    <QueryClientProvider client={client}>
      <Form />
    </QueryClientProvider>,
  );
});
afterEach(cleanup);

test("the address follows the name until someone writes their own, and saves only once", async () => {
  const user = userEvent.setup();
  let finish = () => {};
  onSave.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
  await user.type(name(), "Test Lamps");
  const slug = screen.getByRole<HTMLInputElement>("textbox", { name: "Address on the website" });
  expect(slug.value).toBe("test-lamps");
  await user.clear(slug);
  await user.type(slug, "lamps");
  await user.type(name(), " Two");
  expect(slug.value).toBe("lamps");

  await user.dblClick(button("Save"));
  await user.keyboard("{Escape}");
  expect(onSave).toHaveBeenCalledExactlyOnceWith({
    ...EMPTY,
    name: "Test Lamps Two",
    slug: "lamps",
    sortOrder: 0,
  });
  expect(onClose).not.toHaveBeenCalled();
  finish();
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
});

test("a refused save keeps the input, marks the field and gives it the focus", async () => {
  const user = userEvent.setup();
  const taken = "Another category already has this name.";
  onSave.mockRejectedValue(new ApiError(409, { code: "CONFLICT", message: taken, fields: { name: taken } }));
  await user.type(name(), "Lighting");
  await user.click(button("Save"));
  await waitFor(() => expect(document.activeElement).toBe(name()));
  expect(name().value).toBe("Lighting");
  expect(name().getAttribute("aria-invalid")).toBe("true");
  expect(onClose).not.toHaveBeenCalled();
});

test("someone else's change offers the latest version", async () => {
  const user = userEvent.setup();
  onSave.mockRejectedValue(new ApiError(409, { code: "VERSION_CONFLICT", message: "Changed by someone else." }));
  await user.type(name(), "Lighting");
  await user.click(button("Save"));
  expect(await screen.findByText("What you changed here will be lost.")).toBeTruthy();
  await user.click(button("Load the latest version"));
  expect(onReload).toHaveBeenCalledOnce();
});

test("closing asks only when something would be lost", async () => {
  const user = userEvent.setup();
  await user.click(button("Cancel"));
  expect(onClose).toHaveBeenCalledOnce();
  onClose.mockClear();
  await user.type(name(), "P");
  await user.keyboard("{Escape}");
  await user.click(button("Go back"));
  expect(onClose).not.toHaveBeenCalled();
  await user.keyboard("{Escape}");
  await user.click(button("Close without saving"));
  expect(onClose).toHaveBeenCalledOnce();
});

test("a picture: wrong files are refused here, cancel, retry, replace and remove", async () => {
  const user = userEvent.setup({ applyAccept: false });
  const input = () => document.querySelector<HTMLInputElement>("input[type=file]")!;
  await user.upload(input(), new File(["x"], "photo.svg", { type: "image/svg+xml" }));
  expect(screen.getByText("This is not a JPG, PNG or WebP picture.")).toBeTruthy();
  await user.upload(input(), png(5 * 1024 * 1024 + 1));
  expect(screen.getByText("This file is larger than 5 MB. Choose a smaller one.")).toBeTruthy();
  expect(api.uploadFile).not.toHaveBeenCalled();

  // still on its way: saving waits, and it can be cancelled
  vi.mocked(api.uploadFile).mockReturnValueOnce(new Promise(() => {}));
  await user.type(name(), "Lighting");
  await user.upload(input(), png());
  await waitFor(() => expect(api.uploadFile).toHaveBeenCalledOnce());
  await user.click(button("Save"));
  expect(
    await screen.findByText("The picture isn't uploaded yet. Wait until it is done, try again or remove it."),
  ).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
  const signal = vi.mocked(api.uploadFile).mock.lastCall![3]!;
  await user.click(button("Remove photo.png"));
  expect(signal.aborted).toBe(true);
});

test("a failed upload can be sent again, and the picture can be removed", async () => {
  const user = userEvent.setup();
  const input = () => document.querySelector<HTMLInputElement>("input[type=file]")!;
  vi.mocked(api.uploadFile)
    .mockRejectedValueOnce(new ApiError(0, { code: "NETWORK", message: "No connection." }))
    .mockResolvedValueOnce({ uploadId: "u1", url: "/media/categories/u1.png" });
  await user.upload(input(), png());
  // a failed one is not left out in silence
  const again = await screen.findByRole("button", { name: "Upload photo.png again" });
  await user.type(name(), "Lighting");
  await user.click(button("Save"));
  expect(await screen.findByText(/The picture isn't uploaded yet/)).toBeTruthy();
  expect(onSave).not.toHaveBeenCalled();
  await user.click(again);
  expect((await screen.findByRole<HTMLImageElement>("img", { name: "The photo now" })).src).toContain("u1.png");
  expect(button("Replace photo")).toBeTruthy();
  await user.click(button("Remove photo"));
  expect(screen.queryByRole("img", { name: "The photo now" })).toBeNull();
  expect(document.activeElement).toBe(button("Add photo"));
});

test("it can ask once more before saving, and stands safely inside another form", async () => {
  cleanup();
  const outer = vi.fn();
  function Asking() {
    const methods = useForm<{ name: string }>({ defaultValues: { name: "" } });
    return (
      <FormDialog
        title="Add"
        saveLabel="Save"
        methods={methods}
        confirm={({ name }) => ({ title: `Really ${name}?`, description: "It stays.", confirmLabel: "Yes" })}
        onSave={(values) => onSave(values as CategoryValues)}
        onClose={onClose}
        onReload={onReload}
      >
        {() => <input aria-label="Name" {...methods.register("name")} />}
      </FormDialog>
    );
  }
  render(
    <QueryClientProvider client={client}>
      <form onSubmit={outer}>
        <Asking />
      </form>
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  await user.type(name(), "Ravi");
  await user.click(button("Save"));
  await screen.findByRole("dialog", { name: "Really Ravi?" });
  await user.click(button("Go back"));
  expect(onSave).not.toHaveBeenCalled();
  await user.click(button("Save"));
  await user.click(await screen.findByRole("button", { name: "Yes" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(onSave).toHaveBeenCalledExactlyOnceWith({ name: "Ravi" });
  expect(outer).not.toHaveBeenCalled();
});
