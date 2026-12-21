import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockApi, renderAt } from "./helpers";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() }, Toaster: () => null }));

const ID = "NT0000001";
const me = {
  id: "u1",
  email: "me@notrap.co",
  firstName: "Me",
  lastName: "Person",
  roles: ["provider"],
  isProvider: true,
  isClient: false,
};

const detail = {
  agreement: {
    id: ID,
    title: "Website rebuild",
    status: "draft",
    created_at: "2026-12-01T00:00:00Z",
    provider_email: "me@notrap.co",
    provider_first_name: "Pat",
    provider_last_name: "Provider",
    client_email: "c@example.test",
    client_first_name: "Cleo",
    client_last_name: "Client",
    item_count: 1,
    approved_item_count: 0,
    changes_count: 0,
    pending_count: 1,
    my_role: "owner",
    member_count: 1,
    open_cr_count: 0,
    cr_count: 0,
  },
  items: [
    {
      id: "i1",
      section: "Scope of Work",
      name: "Build the landing page",
      by: "provider",
      status: "awaiting_review",
      asset_id: null,
      note: null,
      created_at: "2026-12-02T10:00:00Z",
    },
  ],
  side: "provider",
  myRole: "owner",
  myDesignation: null,
  canViewFinancials: true,
  lastRemindedAt: null,
};

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("notrap_consent", "declined");
  localStorage.setItem("notrap_access", "tok");
  localStorage.setItem("notrap_user", JSON.stringify(me));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Edit agreement: Send to client", () => {
  const STATUS = `PATCH /agreements/${ID}/status`;
  const serve = () =>
    mockApi({
      [`GET /agreements/${ID}`]: { body: detail },
      [`GET /agreements/${ID}/members`]: { body: { members: [] } },
      [`GET /agreements/${ID}/change-requests`]: { body: { changeRequests: [] } },
      [STATUS]: { body: { agreement: {} } },
    });

  // The full app tree renders <html> inside the test container and Radix cannot hide that nested document, so only
  // one dialog may be opened per file here. Cancel and Escape are covered by confirm-dialog.test.tsx.
  it("asks in a dialog with Cancel focused, not window.confirm, and sends once confirmed", async () => {
    const nativeConfirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const api = serve();
    await renderAt(`/agreements/${ID}/edit`);
    fireEvent.click(await screen.findByRole("button", { name: /send to client/i }));

    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/Send "Website rebuild" to Cleo Client\?/);
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus(),
    );
    expect(api.calls.some((c) => c.key === STATUS)).toBe(false);

    fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
    await waitFor(() =>
      expect(api.calls.find((c) => c.key === STATUS)?.body).toEqual({
        status: "waiting_for_client",
      }),
    );
    expect(nativeConfirm).not.toHaveBeenCalled();
  });
});
