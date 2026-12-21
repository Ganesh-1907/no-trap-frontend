import { api, ApiClientError } from "./api";
import type { ProjectRole } from "./agreements";
import type { FileKind, ProjectFile } from "./projects";

// Helpers for the Documents tab. Listing lives in projects.ts (`listProjectFiles`) and uploading in api.ts
// (`uploadFileToR2` with `agreementId`); this file holds the filters, permission rules and formatting.

export type { FileKind };

/** The `kind` values the files API accepts for the filter. */
export const KIND_FILTERS: { value: FileKind | ""; label: string }[] = [
  { value: "", label: "All files" },
  { value: "document", label: "Documents" },
  { value: "image", label: "Images" },
  { value: "audio", label: "Audio" },
  { value: "video", label: "Video" },
  { value: "other", label: "Other" },
];

export const KIND_LABEL: Record<FileKind, string> = {
  document: "Document",
  image: "Image",
  audio: "Audio",
  video: "Video",
  other: "Other",
};

/** Everyone except a viewer adds documents (the server refuses viewers). */
export const canUploadDocuments = (role: ProjectRole | undefined): boolean =>
  role === "owner" || role === "developer" || role === "client";

/**
 * Mirrors DELETE /files/:id for a project file: the project owner, or the file's uploader while they are an active
 * member who is not a viewer. The server stays the authority.
 */
export function canDeleteDocument(
  role: ProjectRole | undefined,
  userId: string | undefined,
  doc: Pick<ProjectFile, "uploadedBy">,
): boolean {
  if (!role) return false;
  if (role === "owner") return true;
  return role !== "viewer" && !!userId && doc.uploadedBy === userId;
}

export const deleteDocument = (id: string) =>
  api(`/files/${encodeURIComponent(id)}`, { method: "DELETE" });

// Limits come from the server (files.routes.ts): 100 MB through the proxy upload and a blocklist of active content.
export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const BLOCKED_MIME =
  /^(text\/html|application\/xhtml\+xml|image\/svg\+xml|(application|text)\/(x-)?javascript|application\/x-(msdownload|msdos-program|sh))/i;

/** A reason the server would refuse this file anyway (so we do not send it), or null. */
export function validateUpload(file: File): string | null {
  if (file.size === 0) return "The file is empty";
  if (file.size > MAX_UPLOAD_BYTES) return "The file is larger than 100 MB";
  if (BLOCKED_MIME.test(file.type)) return "That file type isn't allowed";
  return null;
}

export const humanSize = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes < 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let n = bytes / 1024;
  let i = 0;
  while (n >= 1024 && i < units.length - 1) {
    n /= 1024;
    i += 1;
  }
  return `${n >= 10 ? Math.round(n) : Math.round(n * 10) / 10} ${units[i]}`;
};

/** Fixed locale and zone so server and browser render the same text. */
export const formatDate = (ms: number): string =>
  Number.isFinite(ms)
    ? new Date(ms).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      })
    : "";

export const errorMessage = (err: unknown, fallback: string): string =>
  err instanceof Error && err.message ? err.message : fallback;

export const isStatus = (err: unknown, ...statuses: number[]): boolean =>
  err instanceof ApiClientError && statuses.includes(err.status);
