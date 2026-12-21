import { api, ApiClientError } from "./api";
import type { ProjectRole } from "./agreements";

// Client for the projects workspace: designations, scope of work, project documents.
// The agreement id doubles as the project id (one project = one agreement).

// ─── Designations ────────────────────────────────────────────────────────────

/** Display labels the owner can pick when adding someone, with the permission level each one grants. */
export const DESIGNATION_PRESETS: { label: string; role: "developer" | "viewer" }[] = [
  { label: "Incharge manager", role: "developer" },
  { label: "Developer", role: "developer" },
  { label: "Designer", role: "developer" },
  { label: "Tester", role: "viewer" },
  { label: "Viewer", role: "viewer" },
];

/**
 * The permission level a preset designation suggests ("Tester" -> read only), or `null` for anything else.
 * The designation is only a label: free text never implies a permission, and the match ignores case and
 * surrounding spaces so "tester " is the same as "Tester".
 */
export function roleForDesignation(label: string): "developer" | "viewer" | null {
  return presetForDesignation(label)?.role ?? null;
}

/** The preset a typed designation matches (same rule as `roleForDesignation`), or `null` for free text. */
export function presetForDesignation(
  label: string,
): { label: string; role: "developer" | "viewer" } | null {
  const wanted = label.trim().toLowerCase();
  if (!wanted) return null;
  return DESIGNATION_PRESETS.find((p) => p.label.toLowerCase() === wanted) ?? null;
}

/**
 * The "You are: ..." label for a project. It comes from the person's membership of this project, never from their
 * account type: the owner is the Provider, the client is the Client, everyone else shows their designation.
 */
export function roleBadgeLabel(role: ProjectRole, designation: string | null | undefined): string {
  if (role === "owner") return "Provider";
  if (role === "client") return "Client";
  const label = designation?.trim();
  if (label) return label;
  return role === "developer" ? "Developer" : "Viewer";
}

// ─── Scope of Work ───────────────────────────────────────────────────────────

export type Scope = {
  id: string;
  agreementId: string;
  title: string;
  /** A TipTap/ProseMirror document (`{ type: "doc", content: [...] }`). */
  content: unknown;
  /** Bumped by the server on every save; send it back as `baseVersion` to detect concurrent edits. */
  version: number;
  sortOrder: number;
  updatedBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
};

/** Owner and developers edit the scope; the client and viewers read it. */
export const canEditScope = (role: ProjectRole): boolean =>
  role === "owner" || role === "developer";

/** Someone else saved the entry first. `current` is their version, so nothing the user typed has to be lost. */
export class ScopeConflictError extends Error {
  current: Scope;
  constructor(message: string, current: Scope) {
    super(message);
    this.name = "ScopeConflictError";
    this.current = current;
  }
}

const scopesPath = (id: string) => `/agreements/${encodeURIComponent(id)}/scopes`;

export async function listScopes(id: string): Promise<Scope[]> {
  const { scopes } = await api<{ scopes: Scope[] }>(scopesPath(id));
  return scopes;
}

export async function createScope(id: string, title: string): Promise<Scope> {
  const { scope } = await api<{ scope: Scope }>(scopesPath(id), {
    method: "POST",
    body: JSON.stringify({ title }),
  });
  return scope;
}

/** Rename and/or replace the content of an entry. Throws `ScopeConflictError` if `baseVersion` is stale (409). */
export async function saveScope(
  id: string,
  scopeId: string,
  patch: { title?: string; content?: unknown; baseVersion: number },
): Promise<Scope> {
  try {
    const { scope } = await api<{ scope: Scope }>(
      `${scopesPath(id)}/${encodeURIComponent(scopeId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(patch),
      },
    );
    return scope;
  } catch (err) {
    if (err instanceof ApiClientError && err.status === 409) {
      const current = (err.body as { scope?: Scope } | null)?.scope;
      if (current) throw new ScopeConflictError(err.message, current);
    }
    throw err;
  }
}

export const deleteScope = (id: string, scopeId: string) =>
  api(`${scopesPath(id)}/${encodeURIComponent(scopeId)}`, { method: "DELETE" });

// ─── Documents ───────────────────────────────────────────────────────────────

export type FileKind = "document" | "audio" | "video" | "image" | "other";

export type ProjectFile = {
  id: string;
  agreementId: string;
  kind: FileKind;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: number;
  uploadedBy: string | null;
  uploaderEmail: string | null;
};

type FileWire = {
  id: string;
  agreement_id: string;
  kind: FileKind;
  filename: string;
  mime_type: string;
  size_bytes: string | number | null;
  created_at: string;
  uploaded_by?: string | null;
  uploader_email?: string | null;
};

/** Files uploaded to this project, newest first, optionally one kind only. Any member who can see the project can list them. */
export async function listProjectFiles(id: string, kind?: FileKind): Promise<ProjectFile[]> {
  const q = `agreementId=${encodeURIComponent(id)}${kind ? `&kind=${kind}` : ""}`;
  const { assets } = await api<{ assets: FileWire[] }>(`/files?${q}`);
  return assets.map((f) => ({
    id: f.id,
    agreementId: f.agreement_id,
    kind: f.kind,
    filename: f.filename,
    mimeType: f.mime_type,
    sizeBytes: Number(f.size_bytes ?? 0),
    createdAt: new Date(f.created_at).getTime(),
    uploadedBy: f.uploaded_by ?? null,
    uploaderEmail: f.uploader_email ?? null,
  }));
}
