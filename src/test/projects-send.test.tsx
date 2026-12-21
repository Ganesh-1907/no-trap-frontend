import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockApi } from "./helpers";
import { Route as ProjectsRoute } from "@/routes/projects.index";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() }, Toaster: () => null }));

/**
 * Its own file: it opens the row menu and then a confirm dialog, and Radix leaves the next full-app test in the same
 * file spinning after that (see agreement-edit-confirm.test.tsx).
 */
const me = {
  id: "u1",
  email: "me@notrap.co",
  firstName: "Me",
  lastName: "Owner",
  roles: ["provider", "client"],
  isProvider: true,
  isClient: true,
};

function signIn() {
  localStorage.setItem("notrap_access", "tok");
  localStorage.setItem("notrap_user", JSON.stringify(me));
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("notrap_consent", "declined");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const row = (over: Record<string, unknown> = {}) => ({
  id: "NT0000001",
  title: "Website rebuild",
  status: "draft",
  created_at: "2026-12-01T00:00:00Z",
  provider_email: "me@notrap.co",
  provider_first_name: "Me",
  provider_last_name: "Owner",
  client_email: "c@example.test",
  client_first_name: "Cleo",
  client_last_name: "Client",
  provider_phone: null,
  client_phone: null,
  item_count: 0,
  approved_item_count: 0,
  changes_count: 0,
  pending_count: 0,
  client_approved_at: null,
  provider_approved_at: null,
  my_role: "owner",
  my_designation: "Owner",
  member_count: 3,
  ...over,
});

describe("Projects list: Send to client", () => {
  it("offers Send to client in the row menu and shows the server's message when it refuses", async () => {
    signIn();
    const api = mockApi({
      "GET /agreements": { body: { agreements: [row()] } },
      "PATCH /agreements/NT0000001/status": {
        status: 400,
        body: { error: { code: "bad_request", message: "Add at least one item before sending" } },
      },
    });
    // The list on its own under a bare router: in the full app tree (which renders <html> inside the test
    // container) Radix spins when the menu hands over to the confirm dialog.
    const Page = ProjectsRoute.options.component!;
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <Page /> }),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    await router.load();
    render(<RouterProvider router={router} />);
    const trigger = await screen.findByRole("button", { name: /actions for website rebuild/i });
    fireEvent.keyDown(trigger, { key: "Enter" });
    fireEvent.click(await screen.findByRole("menuitem", { name: /send to client/i }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Send" }));
    expect(await screen.findByText("Add at least one item before sending")).toBeInTheDocument();
    // Let the dialog and menu finish closing, so no Radix layer outlives this test.
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
    expect(api.calls.find((c) => c.key === "PATCH /agreements/NT0000001/status")?.body).toEqual({
      status: "waiting_for_client",
    });
    const tr = screen.getByText("Website rebuild").closest("tr")!;
    expect(within(tr).getByText("Draft")).toBeInTheDocument();
  });

});
