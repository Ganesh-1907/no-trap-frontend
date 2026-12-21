import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Agreement } from "@/lib/agreements";
import { ProjectProvider } from "@/components/project-shell";
import { ScopeTab } from "@/components/scope-tab";
import * as projects from "@/lib/projects";
import type { Scope } from "@/lib/projects";

// The editor chunk is held back until the test releases it, to look at what the page shows meanwhile.
const gate = vi.hoisted(() => {
  const g = { release: () => {}, ready: null as Promise<void> | null };
  g.ready = new Promise<void>((resolve) => {
    g.release = resolve;
  });
  return g;
});
vi.mock("@/components/scope-editor", async () => {
  await gate.ready;
  return {
    ScopeEditor: (props: { label?: string; editable: boolean }) => (
      <textarea aria-label={props.label ?? "Scope content"} readOnly={!props.editable} />
    ),
  };
});
vi.mock("@/lib/projects", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/projects")>()),
  listScopes: vi.fn(),
}));

const entry: Scope = {
  id: "s-1",
  agreementId: "NT0000042",
  title: "Login",
  content: { type: "doc", content: [{ type: "paragraph" }] },
  version: 1,
  sortOrder: 1,
  updatedBy: null,
  createdAt: "2026-12-19T10:00:00.000Z",
  updatedAt: "2026-12-19T10:00:00.000Z",
};

const project: Agreement = {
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
};

async function mountUnderRouter(node: React.ReactNode) {
  const root = createRootRoute({ component: Outlet });
  const home = createRoute({ getParentRoute: () => root, path: "/", component: () => <>{node}</> });
  const router = createRouter({
    routeTree: root.addChildren([home]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  await act(async () => {
    render(<RouterProvider router={router} />);
  });
}

afterEach(cleanup);

describe("Scope tab loading states", () => {
  it("shows a skeleton shaped like the list and page while the scopes load (aria-busy, not a bare line)", async () => {
    vi.mocked(projects.listScopes).mockReturnValue(new Promise(() => {}));
    await mountUnderRouter(
      <ProjectProvider value={{ project, refresh: async () => {}, canViewFinancials: false }}>
        <ScopeTab />
      </ProjectProvider>,
    );
    const busy = await screen.findByRole("status", { name: /loading scope of work/i });
    expect(busy).toHaveAttribute("aria-busy", "true");
    expect(busy.querySelector('[data-skeleton="toolbar"]')).not.toBeNull();
    expect(busy.querySelector('[data-skeleton="page"]')).not.toBeNull();
  });

  it("shows the title field and an editor skeleton while the editor chunk loads, then the editor", async () => {
    vi.mocked(projects.listScopes).mockResolvedValue([entry]);
    await mountUnderRouter(
      <ProjectProvider value={{ project, refresh: async () => {}, canViewFinancials: false }}>
        <ScopeTab />
      </ProjectProvider>,
    );
    // The pane itself (title, save state) is there before the editor code arrives.
    expect(await screen.findByLabelText("Scope title")).toHaveValue("Login");
    const busy = await screen.findByRole("status", { name: /loading editor/i });
    expect(busy).toHaveAttribute("aria-busy", "true");
    expect(busy.querySelector('[data-skeleton="toolbar"]')).not.toBeNull();
    expect(screen.queryByRole("textbox", { name: "Scope content" })).not.toBeInTheDocument();

    await act(async () => gate.release());
    expect(await screen.findByRole("textbox", { name: "Scope content" })).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: /loading editor/i })).not.toBeInTheDocument();
  });
});
