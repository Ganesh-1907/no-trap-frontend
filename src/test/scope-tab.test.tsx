import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Agreement, ProjectRole } from "@/lib/agreements";
import { ApiClientError } from "@/lib/api";
import { ProjectProvider } from "@/components/project-shell";
import { ScopeTab } from "@/components/scope-tab";
import * as projects from "@/lib/projects";
import type { Scope } from "@/lib/projects";

vi.mock("@/lib/projects", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/projects")>()),
  listScopes: vi.fn(),
  createScope: vi.fn(),
  saveScope: vi.fn(),
  deleteScope: vi.fn(),
}));

// The TipTap editor has its own tests. Here a textarea stands in for it so the tab's behaviour (autosave, conflicts,
// switching) is tested without ProseMirror: it shows the text of the document it is given and reports a new doc on typing.
vi.mock("@/components/scope-editor", () => {
  type Node = { text?: string; content?: Node[] };
  const textOf = (value: unknown): string => {
    const walk = (n: Node): string => (n.text ?? "") + (n.content ?? []).map(walk).join("");
    return value && typeof value === "object" ? walk(value as Node) : "";
  };
  return {
    ScopeEditor: (props: {
      value: unknown;
      editable: boolean;
      onChange: (doc: unknown) => void;
      label?: string;
    }) => (
      <div>
        {props.editable ? <div role="toolbar" aria-label="Formatting" /> : null}
        <textarea
          aria-label={props.label ?? "Scope content"}
          data-editable={String(props.editable)}
          readOnly={!props.editable}
          value={textOf(props.value)}
          onChange={(e) =>
            props.onChange({
              type: "doc",
              content: [{ type: "paragraph", content: [{ type: "text", text: e.target.value }] }],
            })
          }
        />
      </div>
    ),
  };
});

const m = vi.mocked(projects);

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

const scope = (over: Partial<Scope> = {}): Scope => ({
  id: "s-1",
  agreementId: "NT0000042",
  title: "Login",
  content: doc("Users sign in with email"),
  version: 3,
  sortOrder: 1,
  updatedBy: null,
  createdAt: "2026-12-19T10:00:00.000Z",
  updatedAt: "2026-12-19T10:00:00.000Z",
  ...over,
});

const project = (myRole: ProjectRole | undefined): Agreement => ({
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
  myRole,
});

const A = scope();
const B = scope({
  id: "s-2",
  title: "Payments",
  content: doc("Cards and invoices"),
  version: 5,
  sortOrder: 2,
});

/** The tab lives under the router in the app (it uses the router's navigation blocker), so tests mount it the same way. */
async function mount(role: ProjectRole | null, readOnly = false) {
  const rootRoute = createRootRoute({ component: Outlet });
  const home = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => (
      <ProjectProvider
        value={{
          project: project(role ?? undefined),
          refresh: async () => {},
          canViewFinancials: false,
        }}
      >
        <ScopeTab readOnly={readOnly} />
      </ProjectProvider>
    ),
  });
  const other = createRoute({
    getParentRoute: () => rootRoute,
    path: "/other",
    component: () => <p>Other page</p>,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([home, other]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  let utils!: ReturnType<typeof render>;
  await act(async () => {
    utils = render(<RouterProvider router={router} />);
  });
  return { router, ...utils };
}

/** Render the tab and wait until the scope list has loaded (real timers; tests switch to fake ones afterwards if needed). */
async function renderTab(role: ProjectRole | null = "developer", list: Scope[] = [A, B], readOnly = false) {
  m.listScopes.mockResolvedValue(list);
  const utils = await mount(role, readOnly);
  await screen.findByRole("heading", { level: 2 });
  await waitFor(() =>
    expect(screen.queryByRole("status", { name: /loading scope/i })).not.toBeInTheDocument(),
  );
  // The editor is a lazy chunk: wait for it so each test starts with the editor on screen.
  if (list.length > 0) await screen.findByRole("textbox", { name: "Scope content" });
  return utils;
}

const goOther = (router: Awaited<ReturnType<typeof mount>>["router"]) =>
  act(async () => {
    // A blocked navigation does not settle until the person answers, so it is not awaited.
    void router.navigate({ to: "/other" as never });
    await new Promise((resolve) => setTimeout(resolve, 10));
  });

const type = (text: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: "Scope content" }), {
    target: { value: text },
  });
const retitle = (text: string) =>
  fireEvent.change(screen.getByLabelText("Scope title"), { target: { value: text } });
const advance = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
const status = () => screen.getByRole("status");

let consoleError: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  m.saveScope.mockImplementation(async (_id, scopeId, patch) => ({
    ...(scopeId === "s-2" ? B : A),
    ...(patch.title !== undefined ? { title: patch.title } : {}),
    ...(patch.content !== undefined ? { content: patch.content } : {}),
    version: patch.baseVersion + 1,
  }));
});
afterEach(() => {
  vi.useRealTimers();
  expect(consoleError).not.toHaveBeenCalled();
  consoleError.mockRestore();
  vi.resetAllMocks();
});

describe("ScopeTab: loading the list", () => {
  it("shows a loading state, then the list with the first scope selected", async () => {
    let resolve!: (s: Scope[]) => void;
    m.listScopes.mockReturnValue(new Promise((r) => (resolve = r)));
    await mount("developer");
    expect(await screen.findByRole("status", { name: /loading scope/i })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    expect(m.listScopes).toHaveBeenCalledWith("NT0000042");
    await act(async () => resolve([A, B]));
    const nav = screen.getByRole("navigation", { name: "Scopes" });
    expect(within(nav).getByRole("button", { name: "Login" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(within(nav).getByRole("button", { name: "Payments" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(screen.getByLabelText("Scope title")).toHaveValue("Login");
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue(
      "Users sign in with email",
    );
  });

  it("has exactly one h2 and no h1 (the shell owns the h1)", async () => {
    await renderTab();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
  });

  it("switches the active scope when another title is clicked", async () => {
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Payments" }));
    expect(await screen.findByDisplayValue("Cards and invoices")).toBeInTheDocument();
    expect(screen.getByLabelText("Scope title")).toHaveValue("Payments");
    expect(screen.getByRole("button", { name: "Payments" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(m.saveScope).not.toHaveBeenCalled();
  });

  it("shows an error with a retry button when the list cannot be loaded", async () => {
    m.listScopes.mockRejectedValueOnce(new Error("Network down"));
    await mount("developer");
    expect(await screen.findByRole("alert")).toHaveTextContent(/network down/i);
    m.listScopes.mockResolvedValueOnce([A]);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByLabelText("Scope title")).toHaveValue("Login");
    expect(m.listScopes).toHaveBeenCalledTimes(2);
  });
});

describe("ScopeTab: permissions", () => {
  it.each<ProjectRole>(["client", "viewer"])(
    "%s sees a read-only view: no toolbar, no add, delete, save or title input",
    async (role) => {
      await renderTab(role);
      expect(screen.getByRole("heading", { level: 3, name: "Login" })).toBeInTheDocument();
      const surface = screen.getByRole("textbox", { name: "Scope content" });
      expect(surface).toHaveValue("Users sign in with email");
      expect(surface).toHaveAttribute("data-editable", "false");
      expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Add scope" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /delete/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Save" })).not.toBeInTheDocument();
      expect(screen.queryByLabelText("Scope title")).not.toBeInTheDocument();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      // They can still browse the entries.
      fireEvent.click(screen.getByRole("button", { name: "Payments" }));
      expect(await screen.findByDisplayValue("Cards and invoices")).toBeInTheDocument();
    },
  );

  it("treats an unknown role as read-only", async () => {
    await renderTab(null);
    expect(screen.queryByRole("button", { name: "Add scope" })).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveAttribute(
      "data-editable",
      "false",
    );
  });

  it.each<ProjectRole>(["owner", "developer"])("%s can edit", async (role) => {
    await renderTab(role);
    expect(screen.getByRole("button", { name: "Add scope" })).toBeInTheDocument();
    expect(screen.getByRole("toolbar")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveAttribute(
      "data-editable",
      "true",
    );
  });
});

describe("ScopeTab: empty state", () => {
  it("offers Add scope to editors", async () => {
    await renderTab("owner", []);
    expect(screen.getByText(/no scope of work yet/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add scope" })).toBeInTheDocument();
  });

  it("hides Add scope in a read-only view even for the owner", async () => {
    await renderTab("owner", [], true);
    expect(screen.getByText(/no scope of work yet/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add scope" })).not.toBeInTheDocument();
  });

  it("only explains to read-only viewers", async () => {
    await renderTab("client", []);
    expect(screen.getByText(/no scope of work yet/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add scope" })).not.toBeInTheDocument();
  });

  it("creates the first scope from the empty state", async () => {
    await renderTab("owner", []);
    m.createScope.mockResolvedValue(
      scope({
        id: "s-9",
        title: "Untitled scope",
        content: { type: "doc", content: [] },
        version: 1,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Add scope" }));
    expect(await screen.findByLabelText("Scope title")).toHaveValue("Untitled scope");
    expect(m.createScope).toHaveBeenCalledWith("NT0000042", "Untitled scope");
  });
});

describe("ScopeTab: add and delete", () => {
  it("adds a scope titled 'Untitled scope' and selects it", async () => {
    await renderTab();
    m.createScope.mockResolvedValue(
      scope({
        id: "s-3",
        title: "Untitled scope",
        content: { type: "doc", content: [] },
        version: 1,
        sortOrder: 3,
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Add scope" }));
    expect(await screen.findByRole("button", { name: "Untitled scope" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    expect(m.createScope).toHaveBeenCalledWith("NT0000042", "Untitled scope");
    expect(screen.getByLabelText("Scope title")).toHaveValue("Untitled scope");
  });

  it("shows an error when adding fails and keeps the current scope", async () => {
    await renderTab();
    m.createScope.mockRejectedValue(new Error("Boom"));
    fireEvent.click(screen.getByRole("button", { name: "Add scope" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/boom/i);
    expect(screen.getByLabelText("Scope title")).toHaveValue("Login");
  });

  it("asks for an inline confirmation before deleting, and Cancel deletes nothing", async () => {
    const confirm = vi.spyOn(window, "confirm");
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Delete scope" }));
    expect(screen.getByText(/delete “Login”\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(m.deleteScope).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Confirm delete" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Login" })).toBeInTheDocument();
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it("deletes after the confirmation and selects the next scope", async () => {
    await renderTab();
    m.deleteScope.mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole("button", { name: "Delete scope" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
    await screen.findByDisplayValue("Cards and invoices");
    expect(m.deleteScope).toHaveBeenCalledWith("NT0000042", "s-1");
    expect(screen.queryByRole("button", { name: "Login" })).not.toBeInTheDocument();
    expect(screen.getByLabelText("Scope title")).toHaveValue("Payments");
  });

  it("keeps the scope and shows the error when the delete fails", async () => {
    await renderTab();
    m.deleteScope.mockRejectedValue(new Error("Not allowed"));
    fireEvent.click(screen.getByRole("button", { name: "Delete scope" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/not allowed/i);
    expect(screen.getByRole("button", { name: "Login" })).toBeInTheDocument();
  });
});

describe("ScopeTab: saving", () => {
  it("autosaves once, 1500 ms after the last change, with the loaded version and the document", async () => {
    await renderTab();
    vi.useFakeTimers();
    expect(status()).toHaveTextContent("Saved");
    type("Users sign in");
    type("Users sign in with a passkey");
    expect(status()).toHaveTextContent("Unsaved changes");
    await advance(1499);
    expect(m.saveScope).not.toHaveBeenCalled();
    await advance(1);
    expect(m.saveScope).toHaveBeenCalledTimes(1);
    expect(m.saveScope).toHaveBeenCalledWith("NT0000042", "s-1", {
      content: doc("Users sign in with a passkey"),
      baseVersion: 3,
    });
    expect(status()).toHaveTextContent("Saved");
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue(
      "Users sign in with a passkey",
    );
  });

  it("restarts the debounce on every change", async () => {
    await renderTab();
    vi.useFakeTimers();
    type("a");
    await advance(1000);
    type("ab");
    await advance(1000);
    expect(m.saveScope).not.toHaveBeenCalled();
    await advance(500);
    expect(m.saveScope).toHaveBeenCalledTimes(1);
    expect(m.saveScope.mock.calls[0]?.[2]).toMatchObject({ content: doc("ab") });
  });

  it("shows Saving… while the request is out and uses the returned version for the next save", async () => {
    await renderTab();
    vi.useFakeTimers();
    let finish!: (s: Scope) => void;
    m.saveScope.mockReturnValueOnce(new Promise((r) => (finish = r)));
    type("one");
    await advance(1500);
    expect(status()).toHaveTextContent("Saving…");
    await act(async () => finish(scope({ version: 4, content: doc("one") })));
    expect(status()).toHaveTextContent("Saved");
    type("two");
    await advance(1500);
    expect(m.saveScope).toHaveBeenCalledTimes(2);
    expect(m.saveScope.mock.calls[1]?.[2]).toEqual({ content: doc("two"), baseVersion: 4 });
  });

  it("saves again afterwards when the user kept typing during a save, and never sends two at once", async () => {
    await renderTab();
    vi.useFakeTimers();
    let finish!: (s: Scope) => void;
    m.saveScope.mockReturnValueOnce(new Promise((r) => (finish = r)));
    type("one");
    await advance(1500);
    type("one two");
    await advance(1500);
    expect(m.saveScope).toHaveBeenCalledTimes(1);
    await act(async () => finish(scope({ version: 4 })));
    await advance(1500);
    expect(m.saveScope).toHaveBeenCalledTimes(2);
    expect(m.saveScope.mock.calls[1]?.[2]).toEqual({ content: doc("one two"), baseVersion: 4 });
    expect(status()).toHaveTextContent("Saved");
  });

  it("the Save button saves immediately", async () => {
    await renderTab();
    vi.useFakeTimers();
    type("now");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await advance(0);
    expect(m.saveScope).toHaveBeenCalledTimes(1);
    expect(m.saveScope).toHaveBeenCalledWith("NT0000042", "s-1", {
      content: doc("now"),
      baseVersion: 3,
    });
    await advance(5000);
    expect(m.saveScope).toHaveBeenCalledTimes(1);
  });

  it("does nothing on Save when nothing changed", async () => {
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(m.saveScope).not.toHaveBeenCalled();
  });

  it("renames through the title input (title only, trimmed by the server)", async () => {
    await renderTab();
    vi.useFakeTimers();
    retitle("Sign-in");
    await advance(1500);
    expect(m.saveScope).toHaveBeenCalledWith("NT0000042", "s-1", {
      title: "Sign-in",
      baseVersion: 3,
    });
    expect(screen.getByRole("button", { name: "Sign-in" })).toBeInTheDocument();
  });

  it("shows Saved again, and sends nothing, when the title is edited back to the server value", async () => {
    await renderTab();
    vi.useFakeTimers();
    retitle("Sign-in");
    expect(status()).toHaveTextContent("Unsaved changes");
    retitle("Login");
    expect(status()).toHaveTextContent("Saved");
    await advance(3000);
    expect(m.saveScope).not.toHaveBeenCalled();
    expect(status()).toHaveTextContent("Saved");
  });

  it("does not send an empty title and explains why", async () => {
    await renderTab();
    vi.useFakeTimers();
    retitle("   ");
    expect(screen.getByLabelText("Scope title")).toBeInvalid();
    expect(screen.getByText(/title is required/i)).toBeInTheDocument();
    await advance(3000);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await advance(0);
    expect(m.saveScope).not.toHaveBeenCalled();
    expect(status()).toHaveTextContent("Unsaved changes");
  });

  it("rejects a title over 200 characters but accepts exactly 200", async () => {
    await renderTab();
    vi.useFakeTimers();
    retitle("x".repeat(201));
    expect(screen.getByText(/200 characters or fewer/i)).toBeInTheDocument();
    await advance(3000);
    expect(m.saveScope).not.toHaveBeenCalled();
    retitle("y".repeat(200));
    expect(screen.queryByText(/200 characters or fewer/i)).not.toBeInTheDocument();
    await advance(1500);
    expect(m.saveScope).toHaveBeenCalledWith("NT0000042", "s-1", {
      title: "y".repeat(200),
      baseVersion: 3,
    });
  });

  it("still saves the content when the title is invalid, without the title", async () => {
    await renderTab();
    vi.useFakeTimers();
    retitle("");
    type("kept");
    await advance(1500);
    expect(m.saveScope).toHaveBeenCalledWith("NT0000042", "s-1", {
      content: doc("kept"),
      baseVersion: 3,
    });
    expect(status()).toHaveTextContent("Unsaved changes");
  });

  it("keeps the text and shows 'Couldn't save' when the request fails; Save retries", async () => {
    await renderTab();
    vi.useFakeTimers();
    m.saveScope.mockRejectedValueOnce(new Error("Network down"));
    type("precious");
    await advance(1500);
    expect(status()).toHaveTextContent("Couldn't save");
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue("precious");
    await advance(10_000);
    expect(m.saveScope).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await advance(0);
    expect(m.saveScope).toHaveBeenCalledTimes(2);
    expect(m.saveScope.mock.calls[1]?.[2]).toEqual({ content: doc("precious"), baseVersion: 3 });
    expect(status()).toHaveTextContent("Saved");
  });

  it("the status region is polite and announces changes", async () => {
    await renderTab();
    expect(status()).toHaveAttribute("aria-live", "polite");
  });
});

describe("ScopeTab: someone else saved first (409)", () => {
  const theirs = scope({ version: 7, title: "Login v2", content: doc("Their version") });

  async function conflict() {
    await renderTab();
    vi.useFakeTimers();
    m.saveScope.mockRejectedValueOnce(new projects.ScopeConflictError("Conflict", theirs));
    type("My version");
    await advance(1500);
  }

  it("shows a banner with both actions and keeps the user's text on screen", async () => {
    await conflict();
    const banner = screen.getByRole("alert");
    expect(banner).toHaveTextContent(/someone else/i);
    expect(within(banner).getByRole("button", { name: "Load latest" })).toBeInTheDocument();
    expect(
      within(banner).getByRole("button", { name: "Keep mine and overwrite" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue("My version");
    expect(status()).toHaveTextContent("Someone else changed this");
  });

  it("does not retry on its own while the conflict is unresolved", async () => {
    await conflict();
    type("My version, more");
    await advance(10_000);
    expect(m.saveScope).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue("My version, more");
  });

  it("'Keep mine and overwrite' re-saves the user's text against the current version and leaves their rename alone", async () => {
    await conflict();
    fireEvent.click(screen.getByRole("button", { name: "Keep mine and overwrite" }));
    await advance(0);
    expect(m.saveScope).toHaveBeenCalledTimes(2);
    // The title was never edited here, so it is not sent: their rename survives.
    expect(m.saveScope).toHaveBeenLastCalledWith("NT0000042", "s-1", {
      content: doc("My version"),
      baseVersion: 7,
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(status()).toHaveTextContent("Saved");
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue("My version");
    expect(screen.getByLabelText("Scope title")).toHaveValue("Login v2");
  });

  it("'Keep mine and overwrite' sends the title too when the user did edit it", async () => {
    await renderTab();
    vi.useFakeTimers();
    m.saveScope.mockRejectedValueOnce(new projects.ScopeConflictError("Conflict", theirs));
    retitle("My title");
    type("My version");
    await advance(1500);
    fireEvent.click(screen.getByRole("button", { name: "Keep mine and overwrite" }));
    await advance(0);
    expect(m.saveScope).toHaveBeenLastCalledWith("NT0000042", "s-1", {
      title: "My title",
      content: doc("My version"),
      baseVersion: 7,
    });
  });

  it("'Keep mine and overwrite' after a title-only edit does not overwrite their content", async () => {
    await renderTab();
    vi.useFakeTimers();
    m.saveScope.mockRejectedValueOnce(new projects.ScopeConflictError("Conflict", theirs));
    retitle("My title");
    await advance(1500);
    fireEvent.click(screen.getByRole("button", { name: "Keep mine and overwrite" }));
    await advance(0);
    expect(m.saveScope).toHaveBeenLastCalledWith("NT0000042", "s-1", {
      title: "My title",
      baseVersion: 7,
    });
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue("Their version");
  });

  it("'Load latest' replaces the local text with theirs and does not save", async () => {
    await conflict();
    fireEvent.click(screen.getByRole("button", { name: "Load latest" }));
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue("Their version");
    expect(screen.getByLabelText("Scope title")).toHaveValue("Login v2");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(status()).toHaveTextContent("Saved");
    await advance(5000);
    expect(m.saveScope).toHaveBeenCalledTimes(1);
    // The next edit is based on their version.
    type("Merged");
    await advance(1500);
    expect(m.saveScope).toHaveBeenLastCalledWith("NT0000042", "s-1", {
      content: doc("Merged"),
      baseVersion: 7,
    });
  });

  it("stays on the scope instead of switching when the save before switching conflicts", async () => {
    await renderTab();
    vi.useFakeTimers();
    m.saveScope.mockRejectedValueOnce(new projects.ScopeConflictError("Conflict", theirs));
    type("My version");
    fireEvent.click(screen.getByRole("button", { name: "Payments" }));
    await advance(0);
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue("My version");
    expect(screen.getByRole("button", { name: "Login" })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("alert")).toHaveTextContent(/someone else/i);
  });
});

describe("ScopeTab: switching and leaving with unsaved changes", () => {
  it("saves the current scope first, then switches", async () => {
    await renderTab();
    vi.useFakeTimers();
    type("Unsaved");
    fireEvent.click(screen.getByRole("button", { name: "Payments" }));
    await advance(0);
    expect(m.saveScope).toHaveBeenCalledTimes(1);
    expect(m.saveScope).toHaveBeenCalledWith("NT0000042", "s-1", {
      content: doc("Unsaved"),
      baseVersion: 3,
    });
    expect(screen.getByLabelText("Scope title")).toHaveValue("Payments");
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue(
      "Cards and invoices",
    );
    // Coming back shows what was saved, not the stale list copy.
    fireEvent.click(screen.getByRole("button", { name: "Login" }));
    await advance(0);
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue("Unsaved");
    type("Unsaved, again");
    await advance(1500);
    expect(m.saveScope).toHaveBeenLastCalledWith("NT0000042", "s-1", {
      content: doc("Unsaved, again"),
      baseVersion: 4,
    });
  });

  it("stays put and shows the problem when the title is invalid", async () => {
    await renderTab();
    vi.useFakeTimers();
    retitle("");
    fireEvent.click(screen.getByRole("button", { name: "Payments" }));
    await advance(0);
    expect(screen.getByLabelText("Scope title")).toHaveValue("");
    expect(screen.getByText(/title is required/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Login" })).toHaveAttribute("aria-current", "true");
  });

  it("flushes one pending save on unmount and cancels the timer (no later save, no updates after unmount)", async () => {
    const { unmount } = await renderTab();
    vi.useFakeTimers();
    type("Leaving");
    unmount();
    await advance(10_000);
    expect(m.saveScope).toHaveBeenCalledTimes(1);
    expect(m.saveScope).toHaveBeenCalledWith("NT0000042", "s-1", {
      content: doc("Leaving"),
      baseVersion: 3,
    });
  });

  it("does not save on unmount when nothing is pending", async () => {
    const { unmount } = await renderTab();
    unmount();
    expect(m.saveScope).not.toHaveBeenCalled();
  });

  it("does not update state when a save finishes after unmount", async () => {
    const { unmount } = await renderTab();
    vi.useFakeTimers();
    let finish!: (s: Scope) => void;
    m.saveScope.mockReturnValueOnce(new Promise((r) => (finish = r)));
    type("slow");
    await advance(1500);
    unmount();
    await act(async () => finish(scope({ version: 4 })));
    // afterEach asserts that console.error (React's setState-after-unmount warning) was never called.
    expect(m.saveScope).toHaveBeenCalledTimes(1);
  });
});

describe("ScopeTab: why a save failed", () => {
  it("shows the server's reason for an over-size document and keeps the text", async () => {
    await renderTab();
    vi.useFakeTimers();
    m.saveScope.mockRejectedValueOnce(
      new ApiClientError(400, "validation_error", "Scope content is too large (1 MB maximum)"),
    );
    type("huge");
    await advance(1500);
    expect(screen.getByRole("alert")).toHaveTextContent(/too large \(1 MB maximum\)/);
    expect(status()).toHaveTextContent("Couldn't save");
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue("huge");
  });

  it.each([
    [403, "forbidden", "You do not have permission to edit this scope"],
    [404, "not_found", "Scope not found"],
  ])("shows the reason for a %i", async (statusCode, code, message) => {
    await renderTab();
    vi.useFakeTimers();
    m.saveScope.mockRejectedValueOnce(new ApiClientError(statusCode, code, message));
    type("x");
    await advance(1500);
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    expect(status()).toHaveTextContent("Couldn't save");
  });

  it("clears the reason once a later save succeeds", async () => {
    await renderTab();
    vi.useFakeTimers();
    m.saveScope.mockRejectedValueOnce(new ApiClientError(400, "validation_error", "Too big"));
    type("x");
    await advance(1500);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await advance(0);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(status()).toHaveTextContent("Saved");
  });
});

describe("ScopeTab: leaving with unsaved text", () => {
  const prevented = () => {
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("asks the browser to confirm closing or reloading only while something is unsaved", async () => {
    await renderTab();
    expect(prevented()).toBe(false);
    type("draft");
    expect(prevented()).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(status()).toHaveTextContent("Saved"));
    expect(prevented()).toBe(false);
  });

  it("removes the beforeunload handler when the tab goes away", async () => {
    const { unmount } = await renderTab();
    type("draft");
    expect(prevented()).toBe(true);
    unmount();
    expect(prevented()).toBe(false);
  });

  it("navigates straight away when nothing is unsaved", async () => {
    const { router } = await renderTab();
    await goOther(router);
    expect(await screen.findByText("Other page")).toBeInTheDocument();
    expect(m.saveScope).not.toHaveBeenCalled();
  });

  it("saves a plain unsaved draft first and then lets the navigation through", async () => {
    const { router } = await renderTab();
    type("Almost lost");
    await goOther(router);
    expect(await screen.findByText("Other page")).toBeInTheDocument();
    expect(m.saveScope).toHaveBeenCalledTimes(1);
    expect(m.saveScope).toHaveBeenCalledWith("NT0000042", "s-1", {
      content: doc("Almost lost"),
      baseVersion: 3,
    });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("blocks and asks when the save on leave fails; Stay keeps everything, Leave discards", async () => {
    const { router } = await renderTab();
    m.saveScope.mockRejectedValueOnce(new ApiClientError(500, "server_error", "Server hiccup"));
    type("Precious");
    await goOther(router);
    const prompt = await screen.findByRole("alertdialog");
    expect(within(prompt).getByRole("button", { name: "Stay" })).toBeInTheDocument();
    expect(screen.queryByText("Other page")).not.toBeInTheDocument();

    fireEvent.click(within(prompt).getByRole("button", { name: "Stay" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue("Precious");

    await goOther(router);
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Leave and discard changes",
      }),
    );
    expect(await screen.findByText("Other page")).toBeInTheDocument();
    // Leaving on purpose discards: the unmount does not quietly save it after all.
    await new Promise((r) => setTimeout(r, 20));
    expect(m.saveScope).toHaveBeenCalledTimes(1);
  });

  it("blocks without trying to save when a conflict is pending", async () => {
    const { router } = await renderTab();
    m.saveScope.mockRejectedValueOnce(
      new projects.ScopeConflictError("Conflict", scope({ version: 7, content: doc("Theirs") })),
    );
    type("Mine");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Someone else changed this");
    await goOther(router);
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/someone else/i);
    expect(m.saveScope).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Other page")).not.toBeInTheDocument();
  });

  it("blocks when the title is invalid, without saving", async () => {
    const { router } = await renderTab();
    retitle("");
    await goOther(router);
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/title/i);
    expect(m.saveScope).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Stay" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.getByLabelText("Scope title")).toHaveValue("");
  });

  it("Escape in the leave dialog means Stay: the dialog closes and focus returns to the editor", async () => {
    const { router, unmount } = await renderTab();
    m.saveScope.mockRejectedValueOnce(new ApiClientError(500, "server_error", "Server hiccup"));
    type("Precious");
    await goOther(router);
    const prompt = await screen.findByRole("alertdialog");
    fireEvent.keyDown(within(prompt).getByRole("button", { name: "Stay" }), { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(screen.queryByText("Other page")).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveFocus(),
    );
    expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveValue("Precious");
    // Unmounting flushes the unsaved text; let that happen inside this test so it cannot leak into the next one.
    unmount();
    await new Promise((r) => setTimeout(r, 20));
  });

  it("Stay also returns focus to the editor", async () => {
    const { router, unmount } = await renderTab();
    m.saveScope.mockRejectedValueOnce(new ApiClientError(500, "server_error", "Server hiccup"));
    type("Precious");
    await goOther(router);
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Stay" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("textbox", { name: "Scope content" })).toHaveFocus(),
    );
    unmount();
    await new Promise((r) => setTimeout(r, 20));
  });

  it("lets the navigation through when a save succeeds while the leave dialog is showing", async () => {
    const { router } = await renderTab();
    m.saveScope.mockRejectedValueOnce(new ApiClientError(500, "server_error", "Server hiccup"));
    type("Precious");
    await goOther(router);
    await screen.findByRole("alertdialog");
    // The person fixes the problem (here: the retry works) with the Save button behind the dialog.
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Other page")).toBeInTheDocument();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(m.saveScope).toHaveBeenCalledTimes(2);
  });

  it("does not guard read-only viewers", async () => {
    const { router } = await renderTab("viewer");
    expect(
      (() => {
        const e = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(e);
        return e.defaultPrevented;
      })(),
    ).toBe(false);
    await goOther(router);
    expect(await screen.findByText("Other page")).toBeInTheDocument();
  });
});
