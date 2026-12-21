import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DESIGNATION_PRESETS,
  ScopeConflictError,
  canEditScope,
  createScope,
  deleteScope,
  listProjectFiles,
  listScopes,
  roleBadgeLabel,
  roleForDesignation,
  saveScope,
  type Scope,
} from "@/lib/projects";
import type { ProjectRole } from "@/lib/agreements";

const scope = (over: Partial<Scope> = {}): Scope => ({
  id: "11111111-1111-4111-8111-111111111111",
  agreementId: "NT0000001",
  title: "Login",
  content: { type: "doc", content: [] },
  version: 1,
  sortOrder: 1,
  updatedBy: null,
  createdAt: "2026-12-19T10:00:00.000Z",
  updatedAt: "2026-12-19T10:00:00.000Z",
  ...over,
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/** Replace fetch with a mock that answers once, and return it so tests can inspect the request. */
const mockFetch = (status: number, body: unknown) => {
  const fn = vi.fn(async () => json(status, body));
  vi.stubGlobal("fetch", fn);
  return fn;
};
const lastRequest = (fn: ReturnType<typeof mockFetch>) => {
  const [url, init] = fn.mock.calls[0] as unknown as [string, RequestInit];
  return { url, init, body: init.body ? (JSON.parse(String(init.body)) as unknown) : undefined };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("designations", () => {
  it("lists the five presets with the permission level each one grants", () => {
    expect(DESIGNATION_PRESETS).toEqual([
      { label: "Incharge manager", role: "developer" },
      { label: "Developer", role: "developer" },
      { label: "Designer", role: "developer" },
      { label: "Tester", role: "viewer" },
      { label: "Viewer", role: "viewer" },
    ]);
  });

  it("maps a preset designation to its suggested role, ignoring case and surrounding spaces", () => {
    expect(roleForDesignation("Incharge manager")).toBe("developer");
    expect(roleForDesignation("Developer")).toBe("developer");
    expect(roleForDesignation("Designer")).toBe("developer");
    expect(roleForDesignation("Tester")).toBe("viewer");
    expect(roleForDesignation("Viewer")).toBe("viewer");
    expect(roleForDesignation("tester")).toBe("viewer");
    expect(roleForDesignation("  DESIGNER ")).toBe("developer");
    expect(roleForDesignation("incharge MANAGER")).toBe("developer");
  });

  it("has no suggestion (null) for free text, so the permission is never guessed", () => {
    expect(roleForDesignation("QA Tester")).toBeNull();
    expect(roleForDesignation("anything else")).toBeNull();
    expect(roleForDesignation("Design")).toBeNull();
    expect(roleForDesignation("")).toBeNull();
    expect(roleForDesignation("   ")).toBeNull();
  });
});

describe("roleBadgeLabel", () => {
  it("shows Provider for the owner and Client for the client, whatever the designation says", () => {
    expect(roleBadgeLabel("owner", "Owner")).toBe("Provider");
    expect(roleBadgeLabel("owner", null)).toBe("Provider");
    expect(roleBadgeLabel("client", "Product head")).toBe("Client");
    expect(roleBadgeLabel("client", null)).toBe("Client");
  });

  it("shows the designation for developers and viewers", () => {
    expect(roleBadgeLabel("developer", "Incharge manager")).toBe("Incharge manager");
    expect(roleBadgeLabel("viewer", "Tester")).toBe("Tester");
  });

  it("falls back to the role name when there is no usable designation", () => {
    expect(roleBadgeLabel("developer", null)).toBe("Developer");
    expect(roleBadgeLabel("developer", "   ")).toBe("Developer");
    expect(roleBadgeLabel("viewer", null)).toBe("Viewer");
    expect(roleBadgeLabel("viewer", "")).toBe("Viewer");
  });
});

describe("canEditScope", () => {
  it("is true only for the owner and developers", () => {
    const roles: ProjectRole[] = ["owner", "client", "developer", "viewer"];
    expect(roles.filter(canEditScope)).toEqual(["owner", "developer"]);
  });
});

describe("scope API client", () => {
  it("lists a project's scope entries", async () => {
    const fn = mockFetch(200, {
      scopes: [scope(), scope({ id: "2", title: "Billing", sortOrder: 2 })],
    });
    const scopes = await listScopes("NT0000001");
    expect(scopes.map((s) => s.title)).toEqual(["Login", "Billing"]);
    expect(lastRequest(fn).url).toMatch(/\/agreements\/NT0000001\/scopes$/);
  });

  it("creates an entry by title", async () => {
    const fn = mockFetch(201, { scope: scope({ title: "Reports" }) });
    const created = await createScope("NT0000001", "Reports");
    expect(created.title).toBe("Reports");
    const { init, body } = lastRequest(fn);
    expect(init.method).toBe("POST");
    expect(body).toEqual({ title: "Reports" });
  });

  it("saves with the base version it last read and returns the new entry", async () => {
    const fn = mockFetch(200, { scope: scope({ version: 4 }) });
    const content = { type: "doc", content: [{ type: "paragraph" }] };
    const saved = await saveScope("NT0000001", "abc", { content, baseVersion: 3 });
    expect(saved.version).toBe(4);
    const { url, init, body } = lastRequest(fn);
    expect(url).toMatch(/\/agreements\/NT0000001\/scopes\/abc$/);
    expect(init.method).toBe("PATCH");
    expect(body).toEqual({ content, baseVersion: 3 });
  });

  it("rejects with ScopeConflictError carrying the current entry on a 409", async () => {
    const current = scope({ version: 7, title: "Changed by someone else" });
    mockFetch(409, {
      error: { code: "conflict", message: "Someone else changed this" },
      scope: current,
    });

    const err = await saveScope("NT0000001", current.id, { title: "Mine", baseVersion: 6 }).catch(
      (e: unknown) => e,
    );

    expect(err).toBeInstanceOf(ScopeConflictError);
    const conflict = err as ScopeConflictError;
    expect(conflict.current.version).toBe(7);
    expect(conflict.current.title).toBe("Changed by someone else");
    expect(conflict.message).toBe("Someone else changed this");
  });

  it("leaves other failures as ordinary API errors", async () => {
    mockFetch(403, {
      error: { code: "forbidden", message: "Only the service provider and developers can edit" },
    });
    const err = await saveScope("NT0000001", "abc", { title: "x", baseVersion: 1 }).catch(
      (e: unknown) => e,
    );
    expect(err).not.toBeInstanceOf(ScopeConflictError);
    expect((err as Error).message).toMatch(/can edit/);
  });

  it("deletes an entry", async () => {
    const fn = mockFetch(200, { ok: true });
    await deleteScope("NT0000001", "abc");
    const { url, init } = lastRequest(fn);
    expect(url).toMatch(/\/agreements\/NT0000001\/scopes\/abc$/);
    expect(init.method).toBe("DELETE");
  });
});

describe("listProjectFiles", () => {
  it("asks for the project's files and maps the rows", async () => {
    const fn = mockFetch(200, {
      assets: [
        {
          id: "f1",
          agreement_id: "NT0000001",
          kind: "document",
          filename: "brief.pdf",
          mime_type: "application/pdf",
          size_bytes: "2048",
          created_at: "2026-12-19T10:00:00.000Z",
          uploaded_by: "u-dev",
          uploader_email: "dev@example.test",
          owner_email: "owner@example.test",
        },
      ],
    });
    const files = await listProjectFiles("NT0000001");
    expect(lastRequest(fn).url).toMatch(/\/files\?agreementId=NT0000001$/);
    expect(files).toEqual([
      {
        id: "f1",
        agreementId: "NT0000001",
        kind: "document",
        filename: "brief.pdf",
        mimeType: "application/pdf",
        sizeBytes: 2048,
        createdAt: new Date("2026-12-19T10:00:00.000Z").getTime(),
        uploadedBy: "u-dev",
        uploaderEmail: "dev@example.test",
      },
    ]);
  });

  it("filters by kind when asked and tolerates rows without uploader details", async () => {
    const fn = mockFetch(200, {
      assets: [
        {
          id: "f2",
          agreement_id: "NT0000001",
          kind: "image",
          filename: "logo.png",
          mime_type: "image/png",
          size_bytes: null,
          created_at: "2026-12-19T10:00:00.000Z",
        },
      ],
    });
    const files = await listProjectFiles("NT0000001", "image");
    expect(lastRequest(fn).url).toMatch(/\/files\?agreementId=NT0000001&kind=image$/);
    expect(files[0]).toMatchObject({
      kind: "image",
      sizeBytes: 0,
      uploadedBy: null,
      uploaderEmail: null,
    });
  });
});
