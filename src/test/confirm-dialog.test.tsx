import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { useConfirmDialog } from "@/components/confirm-dialog";

const onConfirm = vi.fn();

function Harness({ destructive = false }: { destructive?: boolean }) {
  const { ask, dialog } = useConfirmDialog();
  return (
    <>
      <button
        type="button"
        onClick={() =>
          ask({
            title: "Delete NT0000001?",
            description: "Its files are removed too and this can't be undone.",
            confirmLabel: "Delete",
            destructive,
            onConfirm,
          })
        }
      >
        Open
      </button>
      {dialog}
    </>
  );
}

describe("useConfirmDialog", () => {
  it("renders nothing until asked", () => {
    render(<Harness />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("opens an accessible alert dialog with the question, the description and Cancel focused", async () => {
    onConfirm.mockClear();
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete NT0000001?" });
    expect(dialog).toHaveAccessibleDescription(
      "Its files are removed too and this can't be undone.",
    );
    await waitFor(() => expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus());
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("Cancel closes it without confirming and gives focus back to the button that opened it", async () => {
    onConfirm.mockClear();
    render(<Harness />);
    const open = screen.getByRole("button", { name: "Open" });
    open.focus();
    fireEvent.click(open);
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(onConfirm).not.toHaveBeenCalled();
    await waitFor(() => expect(open).toHaveFocus());
  });

  it("Escape cancels", async () => {
    onConfirm.mockClear();
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("the confirm button runs the action once and closes the dialog", async () => {
    onConfirm.mockClear();
    render(<Harness destructive />);
    fireEvent.click(screen.getByRole("button", { name: "Open" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("when the opener is gone after the action, focus goes to the page's main region, not the body", async () => {
    function Gone() {
      const { ask, dialog } = useConfirmDialog();
      const [removed, setRemoved] = useState(false);
      return (
        <main id="main" tabIndex={-1} data-testid="main">
          <h1>Page</h1>
          {removed ? null : (
            <button
              type="button"
              onClick={() => ask({ title: "Remove it?", onConfirm: () => setRemoved(true) })}
            >
              Remove
            </button>
          )}
          {dialog}
        </main>
      );
    }
    render(<Gone />);
    const open = screen.getByRole("button", { name: "Remove" });
    open.focus();
    fireEvent.click(open);
    fireEvent.click(await screen.findByRole("button", { name: "Confirm" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(screen.getByTestId("main")).toHaveFocus());
    expect(document.body).not.toHaveFocus();
  });

  it("with no opener at all (asked from outside any control), focus also lands on the main region", async () => {
    let ask!: ReturnType<typeof useConfirmDialog>["ask"];
    function Bare() {
      const c = useConfirmDialog();
      ask = c.ask;
      return (
        <main id="main" tabIndex={-1} data-testid="main">
          {c.dialog}
        </main>
      );
    }
    render(<Bare />);
    (document.activeElement as HTMLElement | null)?.blur();
    act(() => ask({ title: "Sure?", onConfirm: () => {} }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(screen.getByTestId("main")).toHaveFocus());
  });
});
