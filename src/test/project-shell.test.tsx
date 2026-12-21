import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Agreement } from "@/lib/agreements";
import { ProjectShell, type ProjectTab } from "@/components/project-shell";

const prefetch = vi.hoisted(() => ({ loadScopeEditor: vi.fn(async () => ({})) }));
vi.mock("@/lib/scope-editor-chunk", () => prefetch);

// The real header pulls in the profile menu (auth, storage); the shell under test only needs a page around it.
vi.mock("@/components/site", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/site")>()),
  SiteShell: ({ children }: { children: React.ReactNode }) => <main>{children}</main>,
}));

const project = (over: Partial<Agreement> = {}): Agreement => ({
  id: "NT0000042",
  title: "Website rebuild",
  status: "Draft",
  items: [],
  createdAt: 0,
  providerName: "P",
  providerEmail: "p@example.test",
  clientName: "C",
  clientEmail: "c@example.test",
  itemCount: 0,
  approvedCount: 0,
  changesCount: 0,
  pendingCount: 0,
  myRole: "owner",
  myDesignation: "Owner",
  ...over,
});

async function renderShell(p: Agreement, tab: ProjectTab = "overview") {
  const root = createRootRoute({
    component: () => (
      <ProjectShell project={p} tab={tab}>
        <p>Tab body</p>
      </ProjectShell>
    ),
  });
  // The header's Edit link points here; the shell test only needs the route to exist.
  const edit = createRoute({
    getParentRoute: () => root,
    path: "/agreements/$id/edit",
    component: () => <p>Edit page</p>,
  });
  const router = createRouter({
    routeTree: root.addChildren([edit]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  render(<RouterProvider router={router} />);
}

describe("ProjectShell", () => {
  it("shows the title once as the page heading, with the NT id and the tab content", async () => {
    await renderShell(project());
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Website rebuild" })).toBeInTheDocument();
    expect(screen.getByText("NT0000042")).toBeInTheDocument();
    expect(screen.getByText("Tab body")).toBeInTheDocument();
  });

  it("links the nine sections to /projects/<id>/<tab> and marks the current one", async () => {
    await renderShell(project(), "scope");
    const nav = screen.getByRole("navigation", { name: "Project sections" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.textContent)).toEqual([
      "Overview",
      "Agreement",
      "Change Requests",
      "Scope of Work",
      "Documents",
      "Commercials",
      "Payments",
      "Team",
      "Chat",
    ]);
    expect(links.map((l) => l.getAttribute("href"))).toEqual(
      [
        "",
        "agreement",
        "changes",
        "scope",
        "documents",
        "commercials",
        "payments",
        "team",
        "chat",
      ].map((t) => `/projects/NT0000042${t && `/${t}`}`),
    );
    expect(within(nav).getByRole("link", { name: "Scope of Work" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(within(nav).getByRole("link", { name: "Chat" })).not.toHaveAttribute("aria-current");
  });

  it("hides Commercials and Payments from developers and viewers", async () => {
    await renderShell(project({ myRole: "developer" }));
    const nav = screen.getByRole("navigation", { name: "Project sections" });
    expect(
      within(nav)
        .getAllByRole("link")
        .map((l) => l.textContent),
    ).toEqual([
      "Overview",
      "Agreement",
      "Change Requests",
      "Scope of Work",
      "Documents",
      "Team",
      "Chat",
    ]);
    expect(within(nav).queryByRole("link", { name: "Commercials" })).toBeNull();
    expect(within(nav).queryByRole("link", { name: "Payments" })).toBeNull();
  });

  it("labels the owner Provider and the client Client", async () => {
    await renderShell(project({ myRole: "owner", myDesignation: "Owner" }));
    expect(screen.getByText(/You are:/)).toHaveTextContent("You are: Provider");
  });

  it("labels a member by the designation they were given on this project", async () => {
    await renderShell(project({ myRole: "developer", myDesignation: "Incharge manager" }));
    expect(screen.getByText(/You are:/)).toHaveTextContent("You are: Incharge manager");
  });

  it("omits the label when the role is not known", async () => {
    await renderShell(project({ myRole: undefined, myDesignation: undefined }));
    expect(screen.queryByText(/You are:/)).not.toBeInTheDocument();
  });

  it("shows a top Edit link to the edit page while the client has not signed off", async () => {
    await renderShell(project({ status: "Waiting for client" }), "scope");
    expect(screen.getByRole("link", { name: /^edit$/i })).toHaveAttribute(
      "href",
      "/agreements/NT0000042/edit",
    );
  });

  it("hides Edit after the client signs off", async () => {
    await renderShell(project({ status: "Accepted", clientApprovedAt: 1764633600000 }), "scope");
    expect(screen.queryByRole("link", { name: /^edit$/i })).toBeNull();
  });

  it("hides Edit for the client", async () => {
    await renderShell(project({ myRole: "client" }), "scope");
    expect(screen.queryByRole("link", { name: /^edit$/i })).toBeNull();
  });

  it("hides the Edit link on the Team and Payments tabs, which stay editable in place", async () => {
    await renderShell(project(), "team");
    expect(screen.queryByRole("link", { name: /^edit$/i })).toBeNull();
  });

  it("does not show Edit on Payments", async () => {
    await renderShell(project(), "payments");
    expect(screen.queryByRole("link", { name: /^edit$/i })).toBeNull();
  });

  it("starts loading the scope editor code when the Scope of Work link is hovered or focused, not before", async () => {
    prefetch.loadScopeEditor.mockClear();
    await renderShell(project());
    const link = screen.getByRole("link", { name: "Scope of Work" });
    expect(prefetch.loadScopeEditor).not.toHaveBeenCalled();
    fireEvent.pointerEnter(link);
    expect(prefetch.loadScopeEditor).toHaveBeenCalledTimes(1);
    prefetch.loadScopeEditor.mockClear();
    fireEvent.focus(link);
    expect(prefetch.loadScopeEditor).toHaveBeenCalledTimes(1);
    prefetch.loadScopeEditor.mockClear();
    fireEvent.pointerEnter(screen.getByRole("link", { name: "Team" }));
    expect(prefetch.loadScopeEditor).not.toHaveBeenCalled();
  });
});
