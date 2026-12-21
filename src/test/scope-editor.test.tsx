import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ScopeEditor } from "@/components/scope-editor";
import { ScopePane, type ScopePaneApi } from "@/components/scope-pane";
import * as projects from "@/lib/projects";
import { normalizeLinkUrl } from "@/lib/scope-link";

vi.mock("@/lib/projects", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/projects")>()),
  saveScope: vi.fn(),
  deleteScope: vi.fn(),
}));

// ProseMirror measures ranges while it scrolls the selection into view; jsdom has no layout, so give it empty boxes.
beforeAll(() => {
  const rect = {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: 0,
    height: 0,
    toJSON: () => ({}),
  };
  const rects = Object.assign([], { item: () => null });
  Range.prototype.getBoundingClientRect = () => rect as DOMRect;
  Range.prototype.getClientRects = () => rects as unknown as DOMRectList;
  Element.prototype.getClientRects = () => rects as unknown as DOMRectList;
  document.elementFromPoint = () => null;
});

const doc = (...blocks: unknown[]) => ({ type: "doc", content: blocks });
const para = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const empty = doc({ type: "paragraph" });

const lastDoc = (fn: ReturnType<typeof vi.fn>) =>
  fn.mock.calls.at(-1)?.[0] as { content: Array<Record<string, unknown>> };

describe("normalizeLinkUrl", () => {
  it.each([
    ["https://example.com/a?b=1", "https://example.com/a?b=1"],
    ["http://example.com", "http://example.com/"],
    ["  https://example.com  ", "https://example.com/"],
    ["mailto:hello@example.com", "mailto:hello@example.com"],
    ["example.com", "https://example.com/"],
    ["www.example.com/path", "https://www.example.com/path"],
    ["localhost:3000/x", "https://localhost:3000/x"],
  ])("accepts %s", (input, expected) => {
    expect(normalizeLinkUrl(input)).toBe(expected);
  });

  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html;base64,PHNjcmlwdD4=",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "ftp://example.com",
    "",
    "   ",
    "http://",
    "not a url",
  ])("rejects %j", (input) => {
    expect(normalizeLinkUrl(input)).toBeNull();
  });
});

describe("ScopeEditor", () => {
  it("renders the stored document", async () => {
    render(
      <ScopeEditor
        value={doc(
          { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Pages" }] },
          para("Home and pricing"),
        )}
        editable={false}
        onChange={() => {}}
      />,
    );
    expect(await screen.findByText("Home and pricing")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Pages" })).toBeInTheDocument();
  });

  it("falls back to an empty document when the value is not a TipTap doc", async () => {
    render(<ScopeEditor value={{}} editable onChange={() => {}} />);
    expect(await screen.findByRole("textbox", { name: "Scope content" })).toBeInTheDocument();
  });

  it("gives the editable surface an accessible name and makes it editable", async () => {
    render(<ScopeEditor value={empty} editable onChange={() => {}} label="Scope content" />);
    const surface = await screen.findByRole("textbox", { name: "Scope content" });
    expect(surface).toHaveAttribute("contenteditable", "true");
    expect(surface).toHaveAttribute("aria-multiline", "true");
  });

  it("is read-only without a toolbar when not editable", async () => {
    render(<ScopeEditor value={doc(para("Read me"))} editable={false} onChange={() => {}} />);
    expect(await screen.findByText("Read me")).toBeInTheDocument();
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    const surface = screen.getByRole("document", { name: "Scope content" });
    expect(surface).toHaveAttribute("contenteditable", "false");
  });

  it("shows a toolbar of named buttons for editors", async () => {
    render(<ScopeEditor value={empty} editable onChange={() => {}} />);
    const toolbar = await screen.findByRole("toolbar", { name: "Formatting" });
    for (const name of [
      "Bold",
      "Italic",
      "Heading 2",
      "Heading 3",
      "Bullet list",
      "Numbered list",
      "Link",
      "Undo",
      "Redo",
    ]) {
      expect(toolbar.querySelector(`button[aria-label="${name}"]`), name).not.toBeNull();
    }
    // Marks and blocks report their state; undo/redo do not.
    expect(screen.getByRole("button", { name: "Bold" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "Undo" })).not.toHaveAttribute("aria-pressed");
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
  });

  it("applies formatting, reports the new document and shows the pressed state", async () => {
    const onChange = vi.fn();
    render(<ScopeEditor value={empty} editable onChange={onChange} />);
    const bullets = await screen.findByRole("button", { name: "Bullet list" });
    fireEvent.click(bullets);
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    expect(lastDoc(onChange).content[0]?.["type"]).toBe("bulletList");
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Bullet list" })).toHaveAttribute(
        "aria-pressed",
        "true",
      ),
    );
    expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();
  });

  it("rejects javascript: links with an inline message and does not touch the document", async () => {
    const onChange = vi.fn();
    render(<ScopeEditor value={empty} editable onChange={onChange} />);
    fireEvent.click(await screen.findByRole("button", { name: "Link" }));
    const input = screen.getByLabelText("Link URL");
    fireEvent.change(input, { target: { value: "javascript:alert(1)" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/http, https/i);
    expect(onChange).not.toHaveBeenCalled();
    expect(document.querySelector("a")).toBeNull();
  });

  it("adds a valid link (normalised) and reports it", async () => {
    const onChange = vi.fn();
    render(<ScopeEditor value={empty} editable onChange={onChange} />);
    fireEvent.click(await screen.findByRole("button", { name: "Link" }));
    fireEvent.change(screen.getByLabelText("Link URL"), { target: { value: "example.com/spec" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply link" }));
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const json = JSON.stringify(lastDoc(onChange));
    expect(json).toContain('"href":"https://example.com/spec"');
    expect(screen.queryByLabelText("Link URL")).not.toBeInTheDocument();
    const anchor = document.querySelector("a");
    expect(anchor).toHaveAttribute("href", "https://example.com/spec");
    expect(anchor).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });

  it("never renders an unsafe href that arrives in stored content", async () => {
    const stored = doc({
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "bad",
          marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
        },
        {
          type: "text",
          text: " good",
          marks: [{ type: "link", attrs: { href: "https://example.com/ok" } }],
        },
      ],
    });
    render(<ScopeEditor value={stored} editable={false} onChange={() => {}} />);
    expect(await screen.findByText("bad")).toBeInTheDocument();
    // The good link is rendered as a real anchor...
    const good = screen.getByText("good").closest("a");
    expect(good).toHaveAttribute("href", "https://example.com/ok");
    // ...and the unsafe one is either no anchor at all or an anchor with no usable target.
    const bad = screen.getByText("bad").closest("a");
    if (bad) expect(bad.getAttribute("href") ?? "").toBe("");
    for (const a of Array.from(document.querySelectorAll("a"))) {
      expect(a.getAttribute("href") ?? "").not.toMatch(/^\s*javascript:/i);
    }
  });

  it("drops a pasted link whose scheme is not allowed but keeps the text", async () => {
    const onChange = vi.fn();
    render(<ScopeEditor value={empty} editable onChange={onChange} />);
    const surface = await screen.findByRole("textbox", { name: "Scope content" });
    const html =
      '<p><a href="javascript:alert(1)">click me</a> and <a href="https://example.com/ok">fine</a></p>';
    fireEvent.paste(surface, {
      clipboardData: {
        types: ["text/html", "text/plain"],
        getData: (type: string) =>
          type === "text/html" ? html : type === "text/plain" ? "click me and fine" : "",
        files: [],
        items: [],
      },
    });
    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const json = JSON.stringify(lastDoc(onChange));
    expect(json).toContain("click me");
    expect(json).not.toContain("javascript:");
    expect(json).toContain('"href":"https://example.com/ok"');
  });

  it("does not turn a document with a disallowed link into a stored link when it is set from outside", async () => {
    const bad = doc({
      type: "paragraph",
      content: [
        {
          type: "text",
          text: "evil",
          marks: [{ type: "link", attrs: { href: "data:text/html;base64,AAAA" } }],
        },
      ],
    });
    const { rerender } = render(
      <ScopeEditor value={doc(para("start"))} editable onChange={() => {}} />,
    );
    await screen.findByText("start");
    rerender(<ScopeEditor value={bad} editable onChange={() => {}} />);
    expect(await screen.findByText("evil")).toBeInTheDocument();
    for (const a of Array.from(document.querySelectorAll("a"))) {
      expect(a.getAttribute("href") ?? "").not.toMatch(/^\s*data:/i);
    }
  });

  it("replaces its content when the value prop changes", async () => {
    const { rerender } = render(
      <ScopeEditor value={doc(para("First"))} editable onChange={() => {}} />,
    );
    expect(await screen.findByText("First")).toBeInTheDocument();
    rerender(<ScopeEditor value={doc(para("Second"))} editable onChange={() => {}} />);
    expect(await screen.findByText("Second")).toBeInTheDocument();
    expect(screen.queryByText("First")).not.toBeInTheDocument();
  });

  it("does not report a change when its own value is echoed back", async () => {
    const onChange = vi.fn();
    const { rerender } = render(
      <ScopeEditor value={doc(para("Same"))} editable onChange={onChange} />,
    );
    await screen.findByText("Same");
    rerender(<ScopeEditor value={doc(para("Same"))} editable onChange={onChange} />);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("renders on the server without creating the editor (no DOM access)", () => {
    const html = renderToString(
      <ScopeEditor value={doc(para("Server"))} editable onChange={() => {}} />,
    );
    expect(html).not.toContain("contenteditable");
  });

  it("unmounts cleanly", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { unmount } = render(<ScopeEditor value={empty} editable onChange={() => {}} />);
    await screen.findByRole("textbox", { name: "Scope content" });
    await act(async () => {
      unmount();
    });
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});

// The real editor inside the real pane (the tab tests use a textarea stand-in for the editor).
describe("ScopePane with the real editor", () => {
  const m = vi.mocked(projects);
  const base = (over: Partial<projects.Scope> = {}): projects.Scope => ({
    id: "s-1",
    agreementId: "NT0000042",
    title: "Login",
    content: doc(para("Original text")),
    version: 3,
    sortOrder: 1,
    updatedBy: null,
    createdAt: "2026-12-19T10:00:00.000Z",
    updatedAt: "2026-12-19T10:00:00.000Z",
    ...over,
  });

  async function mountPane() {
    const apiRef = { current: null as ScopePaneApi | null };
    const root = createRootRoute({ component: Outlet });
    const home = createRoute({
      getParentRoute: () => root,
      path: "/",
      component: () => (
        <ScopePane
          agreementId="NT0000042"
          initial={base()}
          editable
          apiRef={apiRef}
          onSaved={() => {}}
          onDeleted={() => {}}
        />
      ),
    });
    const router = createRouter({
      routeTree: root.addChildren([home]),
      history: createMemoryHistory({ initialEntries: ["/"] }),
    });
    await router.load();
    return render(<RouterProvider router={router} />);
  }

  afterEach(() => {
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it("debounces an edit made in the editor and saves its document JSON against the loaded version", async () => {
    m.saveScope.mockImplementation(async (_id, _sid, patch) =>
      base({ version: patch.baseVersion + 1 }),
    );
    await mountPane();
    await screen.findByText("Original text");
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole("button", { name: "Bullet list" }));
    expect(screen.getByRole("status")).toHaveTextContent("Unsaved changes");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1499);
    });
    expect(m.saveScope).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(m.saveScope).toHaveBeenCalledTimes(1);
    const [agreementId, scopeId, patch] = m.saveScope.mock.calls[0] as [
      string,
      string,
      {
        content: { type: string; content: Array<{ type: string }> };
        baseVersion: number;
        title?: string;
      },
    ];
    expect([agreementId, scopeId, patch.baseVersion]).toEqual(["NT0000042", "s-1", 3]);
    expect(patch.title).toBeUndefined();
    expect(patch.content.type).toBe("doc");
    expect(patch.content.content[0]?.type).toBe("bulletList");
    expect(JSON.stringify(patch.content)).toContain("Original text");
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });

  it("remounts the editor with their document on 'Load latest' and drops the local edit", async () => {
    const theirs = base({ version: 7, title: "Login v2", content: doc(para("Their text")) });
    m.saveScope.mockRejectedValueOnce(new projects.ScopeConflictError("Conflict", theirs));
    await mountPane();
    await screen.findByText("Original text");
    fireEvent.click(screen.getByRole("button", { name: "Bullet list" }));
    expect(document.querySelector("ul")).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    const banner = await screen.findByRole("alert");
    // Their version is offered, not applied: the user's edit is still in the editor.
    expect(document.querySelector("ul")).not.toBeNull();
    expect(screen.queryByText("Their text")).not.toBeInTheDocument();

    fireEvent.click(within(banner).getByRole("button", { name: "Load latest" }));
    expect(await screen.findByText("Their text")).toBeInTheDocument();
    expect(screen.queryByText("Original text")).not.toBeInTheDocument();
    expect(document.querySelector("ul")).toBeNull();
    expect(screen.getByLabelText("Scope title")).toHaveValue("Login v2");
    // Fresh editor: nothing left to undo.
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Saved");
  });
});
