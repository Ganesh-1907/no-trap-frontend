import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Agreement, ProjectRole } from "@/lib/agreements";

let currentProject: Agreement;
vi.mock("@/components/project-shell", () => ({
  useProject: () => ({ project: currentProject, refresh: async () => {}, canViewFinancials: true }),
}));

const openAsset = vi.fn(async (_id: string) => {});
const viewAsset = vi.fn(async (_id: string) => {});
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  openAsset: (id: string) => openAsset(id),
  viewAsset: (id: string) => viewAsset(id),
  getStoredUser: () => ({
    id: "u-me",
    email: "me@example.test",
    firstName: "Me",
    lastName: "Self",
    roles: [],
    isProvider: true,
    isClient: false,
  }),
}));

import { DocumentsTab } from "@/components/documents-tab";

const project = (myRole: ProjectRole): Agreement => ({
  id: "NT0000042",
  title: "Website rebuild",
  status: "Accepted",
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

type Wire = {
  id: string;
  agreement_id: string;
  kind: string;
  filename: string;
  mime_type: string;
  size_bytes: string | number;
  created_at: string;
  uploaded_by: string;
  uploader_email: string;
};
const wire = (over: Partial<Wire> = {}): Wire => ({
  id: "f1",
  agreement_id: "NT0000042",
  kind: "document",
  filename: "spec.pdf",
  mime_type: "application/pdf",
  size_bytes: 1536,
  created_at: "2026-12-10T10:00:00.000Z",
  uploaded_by: "u-other",
  uploader_email: "other@example.test",
  ...over,
});

type Call = { method: string; path: string; headers: Record<string, string>; body: unknown };
type Reply = { status?: number; body: unknown };

/** Stub fetch; handlers are keyed "METHOD /path-with-query" and may be replaced per test. */
function stubApi(routes: Record<string, Reply | ((call: Call) => Reply | Promise<Reply>)>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = String(input).replace(/^https?:\/\/[^/]+(\/api)?/, "");
      const method = (init?.method ?? "GET").toUpperCase();
      const call: Call = {
        method,
        path,
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: init?.body,
      };
      calls.push(call);
      const r = routes[`${method} ${path}`];
      if (!r)
        return new Response(
          JSON.stringify({ error: { code: "not_mocked", message: `unmocked ${method} ${path}` } }),
          { status: 500 },
        );
      const reply = typeof r === "function" ? await r(call) : r;
      return new Response(JSON.stringify(reply.body), {
        status: reply.status ?? 200,
        headers: { "Content-Type": "application/json" },
      });
    }),
  );
  return calls;
}

const LIST = "GET /files?agreementId=NT0000042";
const MEMBERS = "GET /agreements/NT0000042/members";
const members: Reply = {
  body: {
    members: [
      {
        user_id: "u-other",
        email: "other@example.test",
        first_name: "Olive",
        last_name: "Other",
        role: "developer",
        status: "active",
        can_view_financials: false,
      },
    ],
  },
};

const pdf = (name = "plan.pdf", size = 8) =>
  new File([new Uint8Array(size).fill(1)], name, { type: "application/pdf" });

beforeEach(() => {
  openAsset.mockClear();
  viewAsset.mockClear();
  currentProject = project("owner");
});
afterEach(() => vi.unstubAllGlobals());

describe("DocumentsTab list", () => {
  it("renders one heading and a row per file with name, kind, size, uploader and date", async () => {
    stubApi({ [LIST]: { body: { assets: [wire()] } }, [MEMBERS]: members });
    render(<DocumentsTab />);
    expect(screen.getByText("Loading documents…")).toBeInTheDocument();
    const item = (await screen.findByText("spec.pdf")).closest("li")!;
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
    expect(screen.queryAllByRole("heading", { level: 1 })).toHaveLength(0);
    expect(within(item).getByText(/Document/)).toBeInTheDocument();
    expect(within(item).getByText(/1\.5 KB/)).toBeInTheDocument();
    expect(within(item).getByText(/Olive Other/)).toBeInTheDocument();
    expect(within(item).getByText(/10 Dec 2026/)).toBeInTheDocument();
  });

  it("falls back to the uploader's email when the member list is not available to this user", async () => {
    stubApi({
      [LIST]: { body: { assets: [wire()] } },
      [MEMBERS]: { status: 403, body: { error: { code: "forbidden", message: "no" } } },
    });
    render(<DocumentsTab />);
    expect(await screen.findByText(/other@example\.test/)).toBeInTheDocument();
  });

  it("shows an empty state", async () => {
    stubApi({ [LIST]: { body: { assets: [] } }, [MEMBERS]: members });
    render(<DocumentsTab />);
    expect(await screen.findByText("No documents yet.")).toBeInTheDocument();
  });

  it("shows an error with a Retry that loads the list again", async () => {
    let first = true;
    stubApi({
      [LIST]: () => {
        if (first) {
          first = false;
          return { status: 500, body: { error: { code: "boom", message: "Server broke" } } };
        }
        return { body: { assets: [wire()] } };
      },
      [MEMBERS]: members,
    });
    render(<DocumentsTab />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Server broke");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("spec.pdf")).toBeInTheDocument();
  });

  it("renders a hostile file name as plain text", async () => {
    const evil = `<img src=x onerror="window.__pwned=1">.pdf`;
    stubApi({ [LIST]: { body: { assets: [wire({ filename: evil })] } }, [MEMBERS]: members });
    const { container } = render(<DocumentsTab />);
    expect(await screen.findByText(evil)).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("filters by kind through the API", async () => {
    const calls = stubApi({
      [LIST]: { body: { assets: [wire()] } },
      "GET /files?agreementId=NT0000042&kind=image": {
        body: {
          assets: [wire({ id: "f2", kind: "image", filename: "logo.png", mime_type: "image/png" })],
        },
      },
      [MEMBERS]: members,
    });
    render(<DocumentsTab />);
    await screen.findByText("spec.pdf");
    fireEvent.change(screen.getByLabelText("Show"), { target: { value: "image" } });
    expect(await screen.findByText("logo.png")).toBeInTheDocument();
    expect(screen.queryByText("spec.pdf")).toBeNull();
    expect(calls.some((c) => c.path.endsWith("kind=image"))).toBe(true);
  });
});

describe("DocumentsTab permissions", () => {
  it.each(["owner", "developer", "client"] as ProjectRole[])(
    "%s sees the upload control",
    async (role) => {
      currentProject = project(role);
      stubApi({ [LIST]: { body: { assets: [] } }, [MEMBERS]: members });
      render(<DocumentsTab />);
      await screen.findByText("No documents yet.");
      expect(screen.getByLabelText("Choose files to upload")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Choose files" })).toBeInTheDocument();
    },
  );

  it.each(["viewer"] as ProjectRole[])("%s sees no upload control", async (role) => {
    currentProject = project(role);
    stubApi({ [LIST]: { body: { assets: [wire()] } }, [MEMBERS]: members });
    render(<DocumentsTab />);
    await screen.findByText("spec.pdf");
    expect(screen.queryByLabelText("Choose files to upload")).toBeNull();
    expect(screen.queryByRole("button", { name: "Choose files" })).toBeNull();
    expect(screen.getByRole("button", { name: "Download spec.pdf" })).toBeInTheDocument();
  });

  it("owner can delete someone else's file; developer cannot, but can delete their own", async () => {
    stubApi({
      [LIST]: {
        body: { assets: [wire(), wire({ id: "f2", filename: "mine.pdf", uploaded_by: "u-me" })] },
      },
      [MEMBERS]: members,
    });
    const view = render(<DocumentsTab />);
    await screen.findByText("spec.pdf");
    expect(screen.getByRole("button", { name: "Delete spec.pdf" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete mine.pdf" })).toBeInTheDocument();
    view.unmount();

    currentProject = project("developer");
    render(<DocumentsTab />);
    await screen.findByText("spec.pdf");
    expect(screen.queryByRole("button", { name: "Delete spec.pdf" })).toBeNull();
    expect(screen.getByRole("button", { name: "Delete mine.pdf" })).toBeInTheDocument();
  });

  it("a client can delete a file they uploaded but not someone else's", async () => {
    currentProject = project("client");
    stubApi({
      [LIST]: {
        body: { assets: [wire(), wire({ id: "f2", filename: "mine.pdf", uploaded_by: "u-me" })] },
      },
      [MEMBERS]: members,
    });
    render(<DocumentsTab />);
    await screen.findByText("spec.pdf");
    expect(screen.queryByRole("button", { name: "Delete spec.pdf" })).toBeNull();
    expect(screen.getByRole("button", { name: "Delete mine.pdf" })).toBeInTheDocument();
  });

  it("read-only view hides upload and delete even for the owner, keeping View and Download", async () => {
    currentProject = project("owner");
    stubApi({
      [LIST]: {
        body: { assets: [wire(), wire({ id: "f2", filename: "mine.pdf", uploaded_by: "u-me" })] },
      },
      [MEMBERS]: members,
    });
    render(<DocumentsTab readOnly />);
    await screen.findByText("spec.pdf");
    expect(screen.queryByTestId("documents-dropzone")).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete spec.pdf" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete mine.pdf" })).toBeNull();
    expect(screen.getByRole("button", { name: "View spec.pdf" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Download spec.pdf" })).toBeInTheDocument();
  });

  it("a client can upload", async () => {
    currentProject = project("client");
    const calls = stubApi({
      [LIST]: { body: { assets: [] } },
      "POST /files/upload": { status: 201, body: { assetId: "f9" } },
      [MEMBERS]: members,
    });
    render(<DocumentsTab />);
    await screen.findByText("No documents yet.");
    fireEvent.change(screen.getByLabelText("Choose files to upload"), {
      target: { files: [pdf()] },
    });
    expect(await screen.findByText("plan.pdf — Uploaded")).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
  });

  it("a viewer never gets Delete, even on a file they uploaded earlier", async () => {
    currentProject = project("viewer");
    stubApi({ [LIST]: { body: { assets: [wire({ uploaded_by: "u-me" })] } }, [MEMBERS]: members });
    render(<DocumentsTab />);
    await screen.findByText("spec.pdf");
    expect(screen.queryByRole("button", { name: /Delete/ })).toBeNull();
  });
});

describe("DocumentsTab download", () => {
  it("opens the file through the signed-URL helper", async () => {
    stubApi({ [LIST]: { body: { assets: [wire()] } }, [MEMBERS]: members });
    render(<DocumentsTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Download spec.pdf" }));
    expect(openAsset).toHaveBeenCalledWith("f1");
  });

  it("opens View through the inline signed-URL helper, not download", async () => {
    stubApi({ [LIST]: { body: { assets: [wire()] } }, [MEMBERS]: members });
    render(<DocumentsTab />);
    fireEvent.click(await screen.findByRole("button", { name: "View spec.pdf" }));
    expect(viewAsset).toHaveBeenCalledWith("f1");
    expect(openAsset).not.toHaveBeenCalled();
  });

  it("reports a failed download inline", async () => {
    openAsset.mockRejectedValueOnce(new Error("Link expired"));
    stubApi({ [LIST]: { body: { assets: [wire()] } }, [MEMBERS]: members });
    render(<DocumentsTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Download spec.pdf" }));
    expect(await screen.findByText(/Link expired/)).toBeInTheDocument();
  });
});

describe("DocumentsTab upload", () => {
  it("uploads with the project id, reports status, and refreshes the list", async () => {
    let listed = 0;
    const calls = stubApi({
      [LIST]: () => {
        listed += 1;
        return { body: { assets: listed === 1 ? [] : [wire({ id: "f9", filename: "plan.pdf" })] } };
      },
      "POST /files/upload": { status: 201, body: { assetId: "f9", r2Key: "k" } },
      [MEMBERS]: members,
    });
    render(<DocumentsTab />);
    await screen.findByText("No documents yet.");
    fireEvent.change(screen.getByLabelText("Choose files to upload"), {
      target: { files: [pdf()] },
    });
    expect(await screen.findByText("plan.pdf — Uploaded")).toBeInTheDocument();
    expect(await screen.findByText("1 file uploaded.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("1 file uploaded.");
    await waitFor(() => expect(listed).toBe(2));
    expect(await screen.findByRole("button", { name: "Download plan.pdf" })).toBeInTheDocument();
    const up = calls.find((c) => c.method === "POST")!;
    expect(up.headers["x-agreement-id"]).toBe("NT0000042");
    expect(up.headers["x-filename"]).toBe("plan.pdf");
    expect(up.headers["x-kind"]).toBe("document");
  });

  it("disables the controls while a file is uploading", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => (release = r));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const path = String(input).replace(/^https?:\/\/[^/]+(\/api)?/, "");
        const method = (init?.method ?? "GET").toUpperCase();
        if (method === "POST") {
          await gate;
          return new Response(JSON.stringify({ assetId: "x" }), { status: 201 });
        }
        if (path.startsWith("/files"))
          return new Response(JSON.stringify({ assets: [] }), { status: 200 });
        return new Response(JSON.stringify(members.body), { status: 200 });
      }),
    );
    render(<DocumentsTab />);
    await screen.findByText("No documents yet.");
    fireEvent.change(screen.getByLabelText("Choose files to upload"), {
      target: { files: [pdf()] },
    });
    expect(await screen.findByText("plan.pdf — Uploading…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Choose files" })).toBeDisabled();
    expect(screen.getByLabelText("Choose files to upload")).toBeDisabled();
    release();
    expect(await screen.findByText("plan.pdf — Uploaded")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Choose files" })).toBeEnabled();
  });

  it("shows the failure with a Retry that uploads the same file again", async () => {
    let attempt = 0;
    const calls = stubApi({
      [LIST]: { body: { assets: [] } },
      "POST /files/upload": () => {
        attempt += 1;
        return attempt === 1
          ? { status: 500, body: { error: { code: "boom", message: "Storage is down" } } }
          : { status: 201, body: { assetId: "f9" } };
      },
      [MEMBERS]: members,
    });
    render(<DocumentsTab />);
    await screen.findByText("No documents yet.");
    fireEvent.change(screen.getByLabelText("Choose files to upload"), {
      target: { files: [pdf()] },
    });
    expect(await screen.findByText(/plan\.pdf — Failed: Storage is down/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Retry plan.pdf" }));
    expect(await screen.findByText("plan.pdf — Uploaded")).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(2);
  });

  it("rejects a blocked type or an empty file before sending anything", async () => {
    const calls = stubApi({ [LIST]: { body: { assets: [] } }, [MEMBERS]: members });
    render(<DocumentsTab />);
    await screen.findByText("No documents yet.");
    const html = new File(["<b>x</b>"], "page.html", { type: "text/html" });
    const empty = new File([], "empty.txt", { type: "text/plain" });
    fireEvent.change(screen.getByLabelText("Choose files to upload"), {
      target: { files: [html, empty] },
    });
    expect(
      await screen.findByText(/page\.html — Failed: That file type isn't allowed/),
    ).toBeInTheDocument();
    expect(screen.getByText(/empty\.txt — Failed: The file is empty/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === "POST")).toBe(false);
  });

  it("accepts files dropped on the drop zone", async () => {
    const calls = stubApi({
      [LIST]: { body: { assets: [] } },
      "POST /files/upload": { status: 201, body: { assetId: "f9" } },
      [MEMBERS]: members,
    });
    render(<DocumentsTab />);
    await screen.findByText("No documents yet.");
    const zone = screen.getByTestId("documents-dropzone");
    fireEvent.drop(zone, { dataTransfer: { files: [pdf("dropped.pdf")] } });
    expect(await screen.findByText("dropped.pdf — Uploaded")).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
  });
});

describe("DocumentsTab delete", () => {
  it("asks inline first, then deletes, announces it and reloads", async () => {
    let listed = 0;
    const calls = stubApi({
      [LIST]: () => {
        listed += 1;
        return { body: { assets: listed === 1 ? [wire()] : [] } };
      },
      "DELETE /files/f1": { body: { ok: true } },
      [MEMBERS]: members,
    });
    render(<DocumentsTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete spec.pdf" }));
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
    expect(screen.getByText("Delete spec.pdf? This cannot be undone.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete spec.pdf" }));
    expect(await screen.findByText("Deleted spec.pdf.")).toBeInTheDocument();
    expect(await screen.findByText("No documents yet.")).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "DELETE")).toHaveLength(1);
  });

  it("Cancel closes the confirm without calling the API", async () => {
    const calls = stubApi({ [LIST]: { body: { assets: [wire()] } }, [MEMBERS]: members });
    render(<DocumentsTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete spec.pdf" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByText(/This cannot be undone/)).toBeNull();
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);
  });

  it("handles a 403 inline and keeps the file", async () => {
    stubApi({
      [LIST]: { body: { assets: [wire()] } },
      "DELETE /files/f1": { status: 403, body: { error: { code: "forbidden", message: "Nope" } } },
      [MEMBERS]: members,
    });
    render(<DocumentsTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete spec.pdf" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete spec.pdf" }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("You don't have permission to delete spec.pdf.");
    expect(screen.getByText("spec.pdf")).toBeInTheDocument();
  });
});

/** A promise whose resolution the test controls, to hold an upload "in flight". */
const deferred = () => {
  let release: () => void = () => {};
  const promise = new Promise<void>((r) => (release = r));
  return { promise, release };
};

describe("DocumentsTab polish", () => {
  it("announces that a drop was ignored while an upload is running", async () => {
    const gate = deferred();
    const calls = stubApi({
      [LIST]: { body: { assets: [] } },
      "POST /files/upload": async () => {
        await gate.promise;
        return { status: 201, body: { assetId: "f9" } };
      },
      [MEMBERS]: members,
    });
    render(<DocumentsTab />);
    await screen.findByText("No documents yet.");
    const zone = screen.getByTestId("documents-dropzone");
    fireEvent.drop(zone, { dataTransfer: { files: [pdf("first.pdf")] } });
    expect(await screen.findByText("first.pdf — Uploading…")).toBeInTheDocument();
    fireEvent.drop(zone, { dataTransfer: { files: [pdf("second.pdf")] } });
    expect(screen.getByRole("status")).toHaveTextContent("Wait for the current upload to finish.");
    expect(screen.queryByText(/second\.pdf/)).toBeNull();
    gate.release();
    expect(await screen.findByText("first.pdf — Uploaded")).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "POST")).toHaveLength(1);
  });

  it("refreshes with the filter that is current when the upload finishes", async () => {
    const gate = deferred();
    const calls = stubApi({
      [LIST]: { body: { assets: [] } },
      "GET /files?agreementId=NT0000042&kind=image": {
        body: {
          assets: [wire({ id: "f2", kind: "image", filename: "logo.png", mime_type: "image/png" })],
        },
      },
      "POST /files/upload": async () => {
        await gate.promise;
        return { status: 201, body: { assetId: "f9" } };
      },
      [MEMBERS]: members,
    });
    render(<DocumentsTab />);
    await screen.findByText("No documents yet.");
    fireEvent.change(screen.getByLabelText("Choose files to upload"), {
      target: { files: [pdf()] },
    });
    await screen.findByText("plan.pdf — Uploading…");
    fireEvent.change(screen.getByLabelText("Show"), { target: { value: "image" } });
    expect(await screen.findByText("logo.png")).toBeInTheDocument();
    const before = calls.length;
    gate.release();
    expect(await screen.findByText("1 file uploaded.")).toBeInTheDocument();
    await waitFor(() => expect(calls.slice(before).some((c) => c.method === "GET")).toBe(true));
    const refresh = calls
      .slice(before)
      .filter((c) => c.method === "GET" && c.path.startsWith("/files"));
    expect(refresh.length).toBeGreaterThan(0);
    for (const c of refresh) expect(c.path).toBe("/files?agreementId=NT0000042&kind=image");
    expect(screen.getByText("logo.png")).toBeInTheDocument();
  });

  it("says the file is gone or cannot be deleted when a 404 leaves it in the reloaded list", async () => {
    stubApi({
      [LIST]: { body: { assets: [wire()] } },
      "DELETE /files/f1": { status: 404, body: { error: { code: "not_found", message: "gone" } } },
      [MEMBERS]: members,
    });
    render(<DocumentsTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete spec.pdf" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete spec.pdf" }));
    expect(
      await screen.findByText("That file is gone or you can't delete it."),
    ).toBeInTheDocument();
    expect(screen.queryByText("That file was already removed.")).toBeNull();
    expect(screen.getByText("spec.pdf")).toBeInTheDocument();
  });

  it("treats a 404 on delete as already removed: reloads the list and says so", async () => {
    let listed = 0;
    stubApi({
      [LIST]: () => {
        listed += 1;
        return { body: { assets: listed === 1 ? [wire()] : [] } };
      },
      "DELETE /files/f1": { status: 404, body: { error: { code: "not_found", message: "gone" } } },
      [MEMBERS]: members,
    });
    render(<DocumentsTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Delete spec.pdf" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete spec.pdf" }));
    expect(await screen.findByText("That file was already removed.")).toBeInTheDocument();
    expect(await screen.findByText("No documents yet.")).toBeInTheDocument();
    expect(screen.queryByText(/permission/)).toBeNull();
    expect(listed).toBe(2);
  });

  it("keeps one always-mounted live region and moves focus to it after an upload and a delete", async () => {
    let listed = 0;
    stubApi({
      [LIST]: () => {
        listed += 1;
        return { body: { assets: listed === 2 ? [wire()] : [] } };
      },
      "POST /files/upload": { status: 201, body: { assetId: "f9" } },
      "DELETE /files/f1": { body: { ok: true } },
      [MEMBERS]: members,
    });
    const { container } = render(<DocumentsTab />);
    await screen.findByText("No documents yet.");
    expect(container.querySelectorAll("[aria-live]")).toHaveLength(1);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("");

    fireEvent.change(screen.getByLabelText("Choose files to upload"), {
      target: { files: [pdf()] },
    });
    await screen.findByText("plan.pdf — Uploaded");
    expect(container.querySelectorAll("[aria-live]")).toHaveLength(1);
    expect(screen.getByRole("status")).toBe(status);
    await waitFor(() => expect(status).toHaveFocus());

    fireEvent.click(await screen.findByRole("button", { name: "Delete spec.pdf" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm delete spec.pdf" }));
    expect(await screen.findByText("Deleted spec.pdf.")).toBeInTheDocument();
    expect(screen.getByRole("status")).toBe(status);
    await waitFor(() => expect(status).toHaveFocus());
  });

  it("does not carry upload state over to another project", async () => {
    stubApi({
      [LIST]: { body: { assets: [] } },
      "GET /files?agreementId=NT0000043": { body: { assets: [] } },
      "POST /files/upload": {
        status: 500,
        body: { error: { code: "boom", message: "Storage is down" } },
      },
      [MEMBERS]: members,
      "GET /agreements/NT0000043/members": members,
    });
    const view = render(<DocumentsTab />);
    await screen.findByText("No documents yet.");
    fireEvent.change(screen.getByLabelText("Choose files to upload"), {
      target: { files: [pdf()] },
    });
    expect(await screen.findByText(/plan\.pdf — Failed/)).toBeInTheDocument();
    currentProject = { ...project("owner"), id: "NT0000043" };
    view.rerender(<DocumentsTab />);
    await screen.findByText("No documents yet.");
    expect(screen.queryByText(/plan\.pdf/)).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("");
  });
});
