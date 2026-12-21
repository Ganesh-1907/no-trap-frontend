import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { AgreementView } from "@/components/agreement-view";
import { mockApi, renderAt } from "./helpers";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() }, Toaster: () => null }));

const ID = "NT0000001";
const AGREEMENT_URL = `GET /agreements/${ID}`;

const me = {
  id: "u1",
  email: "me@notrap.co",
  firstName: "Me",
  lastName: "Person",
  roles: ["provider", "client"],
  // The account holds both roles; only the per-project role may decide what the agreement tab offers.
  isProvider: true,
  isClient: true,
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

type Role = "owner" | "client" | "developer" | "viewer";

const item = (over: Record<string, unknown> = {}) => ({
  id: "i1",
  section: "Documentation",
  name: "Brand guidelines.pdf",
  by: "provider",
  status: "awaiting_review",
  asset_id: null,
  note: null,
  created_at: "2026-12-02T10:00:00Z",
  ...over,
});

const ITEMS = [
  item(),
  item({
    id: "i2",
    section: "Scope of Work",
    name: "Build the landing page",
    status: "awaiting_review",
  }),
];

/** One `GET /agreements/:id` reply, in the wire format the server uses. */
function detail(
  o: {
    status?: string;
    role?: Role;
    items?: unknown[];
    row?: Record<string, unknown>;
    side?: "provider" | "client";
  } = {},
) {
  const role = o.role ?? "owner";
  const items = o.items ?? ITEMS;
  return {
    agreement: {
      id: ID,
      title: "Website rebuild",
      status: o.status ?? "accepted",
      created_at: "2026-12-01T00:00:00Z",
      provider_email: "me@notrap.co",
      provider_first_name: "Pat",
      provider_last_name: "Provider",
      client_email: "c@example.test",
      client_first_name: "Cleo",
      client_last_name: "Client",
      provider_phone: null,
      client_phone: null,
      item_count: items.length,
      approved_item_count: 0,
      changes_count: 0,
      pending_count: items.length,
      client_approved_at: null,
      provider_approved_at: null,
      my_role: role,
      member_count: 3,
      billing_type: "fixed",
      amount_cents: 500000,
      currency: "USD",
      effective_value_cents: 500000,
      open_cr_count: 0,
      cr_count: 0,
      ...o.row,
    },
    items,
    side: o.side ?? (role === "client" ? "client" : "provider"),
    myRole: role,
    myDesignation: role === "developer" ? "Developer" : null,
    canViewFinancials: role === "owner" || role === "client",
    lastRemindedAt: null,
  };
}

const serve = (d: ReturnType<typeof detail>, extra: Parameters<typeof mockApi>[0] = {}) =>
  mockApi({
    [AGREEMENT_URL]: { body: d },
    [`GET /agreements/${ID}/change-requests`]: { body: { changeRequests: [] } },
    [`GET /agreements/${ID}/members`]: { body: { members: [] } },
    ...extra,
  });

const open = async () => {
  const router = await renderAt(`/projects/${ID}/agreement`);
  // The project shell owns the page heading; wait for it before looking at the tab.
  await screen.findByRole("heading", { level: 1, name: "Website rebuild" });
  await screen.findByRole("button", { name: "Agreement Information" });
  return router;
};

/** Open the dedicated Change Requests tab under the same shell. */
const openChanges = async () => {
  const router = await renderAt(`/projects/${ID}/changes`);
  await screen.findByRole("heading", { level: 1, name: "Website rebuild" });
  return router;
};

/**
 * The view on its own under a bare router, for tests that open dialogs. The full app tree renders <html> inside the test
 * container, and Radix cannot hide that nested document, so it spins when a second dialog opens in the same file.
 */
const openView = async () => {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <AgreementView id={ID} /> }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
  await screen.findByRole("button", { name: "Agreement Information" });
};

const NAME_OF_EVERY_ACTION: [string, RegExp][] = [
  ["Send to client", /send to client/i],
  ["Accept", /^accept$/i],
  ["Resubmit for review", /resubmit for review/i],
  ["Countersign", /^countersign$/i],
  ["Cancel agreement", /cancel agreement/i],
  ["Delete", /^delete$/i],
  ["Approve & sign off", /approve & sign off/i],
  ["Send change requests", /send change requests/i],
  ["Send reminder", /send reminder/i],
];
const present = (name: RegExp) => screen.queryByRole("button", { name });

describe("Agreement tab: the existing agreement view inside the project shell", () => {
  it("shows the information accordion without a Change Requests accordion under the shell's single heading", async () => {
    serve(detail({ role: "owner" }));
    await open();

    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    // One site top bar and no second page chrome (breadcrumbs) from the old standalone page.
    expect(screen.getAllByRole("navigation", { name: "Main" })).toHaveLength(1);
    expect(screen.queryByRole("navigation", { name: /breadcrumb/i })).toBeNull();

    expect(screen.getByRole("button", { name: "Agreement Information" })).toBeInTheDocument();
    // Change Requests is its own tab in the project rail.
    expect(screen.queryByRole("button", { name: /^Change Requests/ })).toBeNull();
    // Documents, Scope of Work, Commercials, Payments and Voice Records are their own tabs or live in Documents.
    expect(screen.queryByRole("button", { name: /^Documents \(/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Scope of Work \(/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Voice Records/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Commercials" })).toBeNull();
  });

  it("does not repeat the Team and Chat sections: the Team and Chat tabs own them", async () => {
    serve(detail({ role: "owner" }));
    await open();
    expect(screen.queryByRole("button", { name: /^Team \(/ })).toBeNull();
    expect(screen.queryByRole("region", { name: "Project chat" })).toBeNull();
    expect(screen.queryByText("Project chat")).toBeNull();
    // Only the shell's rail links to the other tabs.
    expect(screen.getByRole("navigation", { name: "Project sections" })).toBeInTheDocument();
  });

  it("opens the old agreement links in the shell, and keeps Edit pointing at the edit page", async () => {
    serve(detail({ status: "draft", role: "owner" }));
    await open();
    expect(screen.getByRole("link", { name: /^edit$/i })).toHaveAttribute(
      "href",
      `/agreements/${ID}/edit`,
    );
  });
});

describe("Draft banner", () => {
  it("tells the owner the project is hidden from the client, and offers the existing Send control", async () => {
    serve(detail({ status: "draft", role: "owner", row: { item_count: 1 } }));
    await open();
    const banner = screen.getByText(
      "Draft — this project is not visible to the client yet. Add the agreement items, then Send to client.",
    );
    expect(banner).toBeInTheDocument();
    // Not dismissible.
    const note = banner.closest("[role='note']") as HTMLElement;
    expect(within(note).queryByRole("button", { name: /dismiss|close/i })).toBeNull();
    // The Send action is reachable from the banner.
    expect(within(note).getByRole("button", { name: /send to client/i })).toBeEnabled();
    expect(screen.getAllByRole("button", { name: /send to client/i })).toHaveLength(1);
  });

  it("lets Send be tried on an empty draft and shows the server's refusal", async () => {
    serve(detail({ status: "draft", role: "owner", items: [] }), {
      [`PATCH /agreements/${ID}/status`]: {
        status: 400,
        body: { error: { code: "bad_request", message: "Add at least one item before sending" } },
      },
    });
    await openView();
    const send = screen.getByRole("button", { name: /send to client/i });
    expect(send).toBeEnabled();
    fireEvent.click(send);
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Add at least one item before sending",
    );
  });

  it("tells a developer the draft has not been sent, with no Send control", async () => {
    serve(detail({ status: "draft", role: "developer" }));
    await open();
    expect(screen.getByText("Draft — not yet sent to the client.")).toBeInTheDocument();
    expect(screen.queryByText(/not visible to the client yet/i)).toBeNull();
    expect(present(/send to client/i)).toBeNull();
  });

  it("tells a viewer the draft has not been sent, with no Send control", async () => {
    serve(detail({ status: "draft", role: "viewer" }));
    await open();
    expect(screen.getByText("Draft — not yet sent to the client.")).toBeInTheDocument();
    expect(screen.queryByText(/not visible to the client yet/i)).toBeNull();
    expect(present(/send to client/i)).toBeNull();
  });

  it("shows no draft banner to the client", async () => {
    serve(detail({ status: "draft", role: "client" }));
    await open();
    expect(screen.queryByText(/^Draft — /)).toBeNull();
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("is absent once the project is no longer a draft", async () => {
    serve(detail({ status: "waiting_for_client", role: "owner" }));
    await open();
    expect(screen.queryByText(/^Draft — /)).toBeNull();
  });
});

describe("Lifecycle actions follow the per-project role, not the account's roles", () => {
  const states: [string, Parameters<typeof detail>[0]][] = [
    ["a draft", { status: "draft" }],
    ["waiting for the client", { status: "waiting_for_client" }],
    ["accepted with flagged items", { status: "accepted", row: { changes_count: 1 } }],
    [
      "accepted and signed off by the client",
      { status: "accepted", row: { client_approved_at: "2026-12-05T00:00:00Z" } },
    ],
    ["cancelled", { status: "cancelled" }],
  ];

  it.each(["developer", "viewer"] as const)(
    "gives a %s no lifecycle action buttons at any stage",
    async (role) => {
      for (const [, s] of states) {
        // `side: "provider"` is what the server reports for the account; it must not matter.
        serve(detail({ ...s, role, side: "provider" }));
        await open();
        for (const [label, name] of NAME_OF_EVERY_ACTION) {
          expect(present(name), `${role} must not see "${label}"`).toBeNull();
        }
        expect(screen.queryByRole("link", { name: /^edit$/i })).toBeNull();
        // And no review controls in the items table.
        expect(screen.queryByRole("button", { name: "Request change" })).toBeNull();
        cleanup();
        vi.unstubAllGlobals();
      }
    },
  );

  it("gives the owner the provider's actions", async () => {
    const expectFor = async (s: Parameters<typeof detail>[0], names: RegExp[]) => {
      serve(detail({ ...s, role: "owner" }));
      await open();
      for (const n of names) expect(present(n), String(n)).toBeInTheDocument();
      cleanup();
      vi.unstubAllGlobals();
    };
    await expectFor({ status: "draft", row: { item_count: 2 } }, [/send to client/i, /^delete$/i]);
    await expectFor({ status: "waiting_for_client" }, [/cancel agreement/i, /send reminder/i]);
    await expectFor({ status: "accepted", row: { changes_count: 1 } }, [/resubmit for review/i]);
    await expectFor({ status: "accepted", row: { client_approved_at: "2026-12-05T00:00:00Z" } }, [
      /^countersign$/i,
    ]);
  });

  it("gives the client the client's actions", async () => {
    const expectFor = async (s: Parameters<typeof detail>[0], names: RegExp[]) => {
      serve(detail({ ...s, role: "client" }));
      await open();
      for (const n of names) expect(present(n), String(n)).toBeInTheDocument();
      cleanup();
      vi.unstubAllGlobals();
    };
    // Waiting on the client: they accept (nobody to remind, it is their turn).
    await expectFor({ status: "waiting_for_client" }, [/^accept$/i]);
    await expectFor({ status: "accepted", row: { changes_count: 1 } }, [/send change requests/i]);
    await expectFor({ status: "accepted" }, [/approve & sign off/i]);
  });

  it("keeps the owner's Edit link off for a client and for a signed-off agreement", async () => {
    serve(detail({ status: "accepted", role: "client" }));
    await open();
    expect(screen.queryByRole("link", { name: /^edit$/i })).toBeNull();
    cleanup();
    vi.unstubAllGlobals();

    serve(
      detail({
        status: "accepted",
        role: "owner",
        row: { client_approved_at: "2026-12-05T00:00:00Z" },
      }),
    );
    await open();
    expect(screen.queryByRole("link", { name: /^edit$/i })).toBeNull();
  });
});

describe("Send change requests is one-shot", () => {
  const flagged = (note: string) => [
    item({ id: "i1", status: "needs_changes", note }),
    item({ id: "i2", section: "Scope of Work", name: "Build the landing page" }),
  ];

  it("is gone once the client's change requests are sent, and says so", async () => {
    let sent = false;
    const { calls } = mockApi({
      [AGREEMENT_URL]: () => ({
        body: detail({
          status: "accepted",
          role: "client",
          items: flagged("Use blue"),
          row: { changes_count: 1 },
        }),
      }),
      [`POST /agreements/${ID}/request-changes`]: () => {
        sent = true;
        return { body: { agreement: {} } };
      },
      [`GET /agreements/${ID}/change-requests`]: { body: { changeRequests: [] } },
      [`GET /agreements/${ID}/members`]: { body: { members: [] } },
    });
    await open();
    fireEvent.click(await screen.findByRole("button", { name: /send change requests/i }));

    await waitFor(() => expect(sent).toBe(true));
    await waitFor(() => expect(present(/send change requests/i)).toBeNull());
    expect(screen.getByText(/change requests (were )?sent to the provider/i)).toBeInTheDocument();
    expect(calls.filter((c) => c.key === `POST /agreements/${ID}/request-changes`)).toHaveLength(1);
  });

  it("stays gone after a reload, until the client flags something new", async () => {
    mockApi({
      [AGREEMENT_URL]: () => ({
        body: detail({
          status: "accepted",
          role: "client",
          items: flagged("Use blue"),
          row: { changes_count: 1 },
        }),
      }),
      [`POST /agreements/${ID}/request-changes`]: { body: { agreement: {} } },
      [`GET /agreements/${ID}/change-requests`]: { body: { changeRequests: [] } },
      [`GET /agreements/${ID}/members`]: { body: { members: [] } },
    });
    await open();
    fireEvent.click(await screen.findByRole("button", { name: /send change requests/i }));
    await waitFor(() => expect(present(/send change requests/i)).toBeNull());
    cleanup();

    // Reload: same flagged items, so nothing new to send.
    await open();
    expect(present(/send change requests/i)).toBeNull();
    cleanup();
    vi.unstubAllGlobals();

    // The client edits their note: that is something the provider has not seen yet.
    mockApi({
      [AGREEMENT_URL]: () => ({
        body: detail({
          status: "accepted",
          role: "client",
          items: flagged("Use green"),
          row: { changes_count: 1 },
        }),
      }),
      [`GET /agreements/${ID}/change-requests`]: { body: { changeRequests: [] } },
      [`GET /agreements/${ID}/members`]: { body: { members: [] } },
    });
    await open();
    expect(present(/send change requests/i)).toBeInTheDocument();
  });

  it("is offered again for the same flag once the provider has resubmitted in between", async () => {
    const serveItems = (items: unknown[], changes: number) =>
      mockApi({
        [AGREEMENT_URL]: () => ({
          body: detail({
            status: "accepted",
            role: "client",
            items,
            row: { changes_count: changes },
          }),
        }),
        [`POST /agreements/${ID}/request-changes`]: { body: { agreement: {} } },
        [`GET /agreements/${ID}/change-requests`]: { body: { changeRequests: [] } },
        [`GET /agreements/${ID}/members`]: { body: { members: [] } },
      });
    serveItems(flagged("Use blue"), 1);
    await open();
    fireEvent.click(await screen.findByRole("button", { name: /send change requests/i }));
    await waitFor(() => expect(present(/send change requests/i)).toBeNull());
    cleanup();
    vi.unstubAllGlobals();

    // The provider fixed it and resubmitted: nothing is flagged any more.
    serveItems(ITEMS, 0);
    await open();
    expect(present(/send change requests/i)).toBeNull();
    cleanup();
    vi.unstubAllGlobals();

    // The client flags the same item with the same words again: a new request, so it can be sent.
    serveItems(flagged("Use blue"), 1);
    await open();
    expect(
      await screen.findByRole("button", { name: /send change requests/i }),
    ).toBeInTheDocument();
  });

  it("is offered again to a different person signed in on the same device", async () => {
    const serveFlagged = () =>
      mockApi({
        [AGREEMENT_URL]: () => ({
          body: detail({
            status: "accepted",
            role: "client",
            items: [
              item({ id: "i1", status: "needs_changes", note: "Use blue" }),
              item({ id: "i2", section: "Scope of Work", name: "Build the landing page" }),
            ],
            row: { changes_count: 1 },
          }),
        }),
        [`POST /agreements/${ID}/request-changes`]: { body: { agreement: {} } },
        [`GET /agreements/${ID}/change-requests`]: { body: { changeRequests: [] } },
        [`GET /agreements/${ID}/members`]: { body: { members: [] } },
      });
    serveFlagged();
    await open();
    fireEvent.click(await screen.findByRole("button", { name: /send change requests/i }));
    await waitFor(() => expect(present(/send change requests/i)).toBeNull());
    cleanup();
    vi.unstubAllGlobals();

    // Someone else signs in on this browser: what the first person sent is not theirs.
    localStorage.setItem(
      "notrap_user",
      JSON.stringify({ ...me, id: "u2", email: "other@notrap.co" }),
    );
    serveFlagged();
    await open();
    expect(
      await screen.findByRole("button", { name: /send change requests/i }),
    ).toBeInTheDocument();
  });

  it("is not offered when nothing is flagged; approving is offered instead", async () => {
    serve(detail({ status: "accepted", role: "client", items: ITEMS }));
    await open();
    expect(present(/send change requests/i)).toBeNull();
    expect(present(/approve & sign off/i)).toBeInTheDocument();
  });
});

describe("Change Requests tab header count", () => {
  const cr = (over: Record<string, unknown> = {}) => ({
    id: "cr1",
    agreement_id: ID,
    number: 1,
    display_id: "CR-1",
    title: "Add dark mode",
    description: "Client wants dark mode",
    status: "submitted",
    priority: "normal",
    raised_by: "u9",
    raised_by_email: "c@example.test",
    created_at: "2026-12-10T00:00:00Z",
    updated_at: "2026-12-10T00:00:00Z",
    ...over,
  });

  it("counts a submitted request, even when the loaded agreement said none were open", async () => {
    serve(detail({ status: "approved", role: "client", row: { open_cr_count: 0 } }), {
      [`GET /agreements/${ID}/change-requests`]: {
        body: {
          changeRequests: [
            cr(),
            cr({ id: "cr2", number: 2, display_id: "CR-2", status: "in_progress" }),
            cr({ id: "cr3", number: 3, display_id: "CR-3", status: "approved" }),
            cr({ id: "cr4", number: 4, display_id: "CR-4", status: "completed" }),
            cr({ id: "cr5", number: 5, display_id: "CR-5", status: "rejected" }),
          ],
        },
      },
    });
    await openChanges();
    // submitted + approved + in progress; completed and rejected are closed.
    expect(
      await screen.findByRole("heading", { name: "Change Requests (3 open)" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("CR-1")).toBeInTheDocument();
  });

  it("updates as soon as a new request is raised", async () => {
    let list: unknown[] = [];
    mockApi({
      [AGREEMENT_URL]: { body: detail({ status: "approved", role: "client" }) },
      [`GET /agreements/${ID}/change-requests`]: () => ({ body: { changeRequests: list } }),
      [`GET /agreements/${ID}/members`]: { body: { members: [] } },
      [`POST /agreements/${ID}/change-requests`]: () => {
        list = [cr()];
        return { status: 201, body: { changeRequest: cr() } };
      },
    });
    await openChanges();
    fireEvent.click(await screen.findByRole("button", { name: /new change request/i }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText(/title/i), {
      target: { value: "Add dark mode" },
    });
    fireEvent.change(within(dialog).getByLabelText(/description/i), {
      target: { value: "Client wants dark mode" },
    });
    fireEvent.submit(dialog.querySelector("form")!);
    expect(
      await screen.findByRole("heading", { name: "Change Requests (1 open)" }),
    ).toBeInTheDocument();
  });
});

describe("Request a change dialog", () => {
  const reviewing = () => detail({ status: "accepted", role: "client", items: ITEMS });

  it("says what is missing instead of silently doing nothing when the reason is empty", async () => {
    const { calls } = serve(reviewing(), {
      [`PATCH /agreements/${ID}/items/i1`]: { body: { item: {} } },
    });
    await openView();
    fireEvent.click(screen.getAllByRole("button", { name: "Request change" })[0]!);
    const dialog = await screen.findByRole("dialog", { name: "Request a change" });

    const flag = within(dialog).getByRole("button", { name: "Flag item" });
    expect(flag).toBeEnabled();
    fireEvent.click(flag);

    const message = within(dialog).getByText("Please describe the change you want.");
    expect(message).toBeVisible();
    expect(message).toHaveAttribute("role", "alert");
    expect(within(dialog).getByLabelText(/what should change/i)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(calls.filter((c) => c.key.startsWith("PATCH"))).toHaveLength(0);

    // Typing clears it; a whitespace-only reason still counts as empty.
    fireEvent.change(within(dialog).getByLabelText(/what should change/i), {
      target: { value: "  " },
    });
    fireEvent.click(flag);
    expect(within(dialog).getByText("Please describe the change you want.")).toBeInTheDocument();
    fireEvent.change(within(dialog).getByLabelText(/what should change/i), {
      target: { value: "Use the blue logo" },
    });
    expect(within(dialog).queryByText("Please describe the change you want.")).toBeNull();

    fireEvent.click(flag);
    await waitFor(() =>
      expect(calls.find((c) => c.key === `PATCH /agreements/${ID}/items/i1`)?.body).toEqual({
        status: "needs_changes",
        note: "Use the blue logo",
      }),
    );
  });

  it("does not show a stale message when the dialog is opened again", async () => {
    serve(reviewing());
    await openView();

    fireEvent.click(screen.getAllByRole("button", { name: "Request change" })[0]!);
    let dialog = await screen.findByRole("dialog", { name: "Request a change" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Flag item" }));
    expect(within(dialog).getByText("Please describe the change you want.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(document.querySelector("[role='dialog']")).toBeNull());

    fireEvent.click(screen.getAllByRole("button", { name: "Request change" })[0]!);
    dialog = await screen.findByRole("dialog", { name: "Request a change" });
    expect(within(dialog).queryByText("Please describe the change you want.")).toBeNull();
  });
});

describe("Confirmations are in-page dialogs, never window.confirm", () => {
  // These open Radix dialogs, so they stay at the end of the file: the full-app tests above must run first.
  it("sends the draft through the existing status call, after an in-page confirmation", async () => {
    const nativeConfirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const { calls } = serve(detail({ status: "draft", role: "owner", row: { item_count: 1 } }), {
      [`PATCH /agreements/${ID}/status`]: { body: { agreement: {} } },
    });
    await openView();
    fireEvent.click(screen.getByRole("button", { name: /send to client/i }));
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent(/Send "Website rebuild" to Cleo Client\?/);
    expect(calls.some((c) => c.key === `PATCH /agreements/${ID}/status`)).toBe(false);
    fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
    await waitFor(() =>
      expect(calls.find((c) => c.key === `PATCH /agreements/${ID}/status`)?.body).toEqual({
        status: "waiting_for_client",
      }),
    );
    expect(nativeConfirm).not.toHaveBeenCalled();
  });

  const STATUS = `PATCH /agreements/${ID}/status`;
  const cases: {
    name: string;
    state: Parameters<typeof detail>[0];
    start: RegExp;
    confirm: string;
    request: string;
    wantBody?: unknown;
  }[] = [
    {
      name: "cancel agreement",
      state: { status: "waiting_for_client", role: "owner" },
      start: /cancel agreement/i,
      confirm: "Cancel agreement",
      request: STATUS,
      wantBody: { status: "cancelled" },
    },
    {
      name: "countersign",
      state: {
        status: "accepted",
        role: "owner",
        row: { client_approved_at: "2026-12-05T00:00:00Z" },
      },
      start: /^countersign$/i,
      confirm: "Countersign",
      request: `POST /agreements/${ID}/countersign`,
    },
    {
      name: "client sign off",
      state: { status: "accepted", role: "client" },
      start: /approve & sign off/i,
      confirm: "Approve and sign off",
      request: `POST /agreements/${ID}/approve`,
    },
    {
      name: "delete",
      state: { status: "draft", role: "owner", row: { item_count: 1 } },
      start: /^delete$/i,
      confirm: "Delete",
      request: `DELETE /agreements/${ID}`,
    },
  ];

  it.each(cases)("$name asks in a dialog with Cancel focused; Cancel sends nothing", async (c) => {
    const nativeConfirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    const { calls } = serve(detail(c.state));
    await openView();
    fireEvent.click(screen.getByRole("button", { name: c.start }));
    const dialog = await screen.findByRole("alertdialog");
    await waitFor(() =>
      expect(within(dialog).getByRole("button", { name: "Cancel" })).toHaveFocus(),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(calls.filter((x) => !x.key.startsWith("GET")).length).toBe(0);
    expect(nativeConfirm).not.toHaveBeenCalled();
  });

  it.each(cases)("$name runs only after the dialog is confirmed", async (c) => {
    const nativeConfirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const { calls } = serve(detail(c.state), {
      [c.request]: { body: { agreement: {}, ok: true } },
    });
    await openView();
    fireEvent.click(screen.getByRole("button", { name: c.start }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: c.confirm }));
    await waitFor(() => expect(calls.some((x) => x.key === c.request)).toBe(true));
    if (c.wantBody) expect(calls.find((x) => x.key === c.request)!.body).toEqual(c.wantBody);
    expect(nativeConfirm).not.toHaveBeenCalled();
  });
});
