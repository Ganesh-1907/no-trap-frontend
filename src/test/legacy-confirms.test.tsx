import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgreementItemsStep, type ItemRow } from "@/components/agreement-items-step";
import { mockApi } from "./helpers";

const ID = "NT0000001";
const rows: ItemRow[] = [
  {
    id: "i1",
    section: "Scope of Work",
    name: "Design 5 pages",
    created_at: "2026-12-02T10:00:00.000Z",
    asset_id: null,
  },
];

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("notrap_access", "tok");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Removing an agreement item (wizard step)", () => {
  const mount = () => {
    const onRemoved = vi.fn();
    render(
      <AgreementItemsStep
        kind="scope"
        agreementId={ID}
        items={rows}
        onAdded={() => {}}
        onRemoved={onRemoved}
      />,
    );
    return onRemoved;
  };

  it("asks in a dialog (not window.confirm) with Cancel focused; Cancel removes nothing", async () => {
    const nativeConfirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const api = mockApi({});
    const onRemoved = mount();
    fireEvent.click(screen.getByRole("button", { name: "Remove Design 5 pages" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/Remove "Design 5 pages"\?/);
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus(),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(api.calls).toHaveLength(0);
    expect(onRemoved).not.toHaveBeenCalled();
    expect(nativeConfirm).not.toHaveBeenCalled();
  });

  it("removes the item once the dialog is confirmed", async () => {
    const nativeConfirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const api = mockApi({ [`DELETE /agreements/${ID}/items/i1`]: { body: { ok: true } } });
    const onRemoved = mount();
    fireEvent.click(screen.getByRole("button", { name: "Remove Design 5 pages" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Remove" }),
    );
    await waitFor(() => expect(onRemoved).toHaveBeenCalledWith("i1"));
    expect(api.calls.map((c) => c.key)).toEqual([`DELETE /agreements/${ID}/items/i1`]);
    expect(nativeConfirm).not.toHaveBeenCalled();
  });
});
