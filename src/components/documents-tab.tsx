import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Eye, Trash2, Upload } from "lucide-react";
import { useProject } from "@/components/project-shell";
import { Button } from "@/components/ui/button";
import { openAsset, uploadFileToR2, viewAsset } from "@/lib/api";
import { listProjectMembers, useSessionUser } from "@/lib/agreements";
import {
  KIND_FILTERS,
  KIND_LABEL,
  canDeleteDocument,
  canUploadDocuments,
  deleteDocument,
  errorMessage,
  formatDate,
  humanSize,
  isStatus,
  validateUpload,
  type FileKind,
} from "@/lib/documents";
import { listProjectFiles, type ProjectFile } from "@/lib/projects";

type UploadItem = {
  key: number;
  file: File;
  status: "uploading" | "done" | "failed";
  error?: string | undefined;
  /** A refused file (empty, too large, blocked type) would be refused again, so it gets no Retry. */
  retryable?: boolean | undefined;
};

type LoadState = "loading" | "ready" | "error";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Project documents: list, download and view. Upload and delete appear only on the Edit page, via `readOnly={false}`. */
export function DocumentsTab({ readOnly = false }: { readOnly?: boolean } = {}) {
  const { project } = useProject();
  // Keyed by project so uploads, filter, notices and uploader names never leak from one project to the next.
  return <DocumentsPanel key={project.id} readOnly={readOnly} />;
}

function DocumentsPanel({ readOnly }: { readOnly: boolean }) {
  const { project } = useProject();
  const { user } = useSessionUser();
  const role = project.myRole;
  const projectId = project.id;
  const canUpload = !readOnly && canUploadDocuments(role);

  const [kind, setKind] = useState<FileKind | "">("");
  const [docs, setDocs] = useState<ProjectFile[]>([]);
  const [state, setState] = useState<LoadState>("loading");
  const [loadError, setLoadError] = useState("");
  const [names, setNames] = useState<Record<string, string>>({});

  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState("");

  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const loadSeq = useRef(0);
  // A refresh that finishes an upload or delete must use the filter chosen meanwhile, not the one it started under.
  const kindRef = useRef<FileKind | "">(kind);
  kindRef.current = kind;
  const nextKey = useRef(1);

  const load = useCallback(
    /** Resolves to the rows now listed, or `null` when the load failed or a newer one replaced it. */
    async (silent = false): Promise<ProjectFile[] | null> => {
      const seq = ++loadSeq.current;
      if (!silent) setState("loading");
      try {
        const rows = await listProjectFiles(projectId, kindRef.current || undefined);
        if (seq !== loadSeq.current) return null;
        setDocs(rows);
        setState("ready");
        return rows;
      } catch (err) {
        if (seq !== loadSeq.current) return null;
        setLoadError(errorMessage(err, "Could not load documents."));
        setState("error");
        return null;
      }
    },
    [projectId],
  );

  useEffect(() => {
    void load();
  }, [load, kind]);

  /** Announce a result in the live region and put focus there, since the control that was used may have gone. */
  const announce = (message: string) => {
    setNotice(message);
    setTimeout(() => statusRef.current?.focus(), 0);
  };

  // Uploader names come from the member list when this person may read it; otherwise the email is shown.
  useEffect(() => {
    let cancelled = false;
    listProjectMembers(projectId)
      .then((members) => {
        if (cancelled) return;
        const map: Record<string, string> = {};
        for (const m of members) {
          const name = `${m.firstName} ${m.lastName}`.trim();
          if (name) map[m.userId] = name;
        }
        setNames(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const runUploads = async (items: UploadItem[]) => {
    setBusy(true);
    setNotice("");
    let ok = 0;
    let failed = 0;
    const patch = (key: number, change: Partial<UploadItem>) =>
      setUploads((prev) => prev.map((u) => (u.key === key ? { ...u, ...change } : u)));
    for (const item of items) {
      const problem = validateUpload(item.file);
      if (problem) {
        patch(item.key, { status: "failed", error: problem, retryable: false });
        failed += 1;
        continue;
      }
      patch(item.key, { status: "uploading", error: undefined, retryable: undefined });
      try {
        await uploadFileToR2(item.file, { agreementId: projectId });
        patch(item.key, { status: "done" });
        ok += 1;
      } catch (err) {
        const message = isStatus(err, 403)
          ? "You don't have permission to upload to this project"
          : errorMessage(err, "Upload failed");
        patch(item.key, { status: "failed", error: message, retryable: true });
        failed += 1;
      }
    }
    setBusy(false);
    announce(
      failed === 0
        ? `${plural(ok, "file", "files")} uploaded.`
        : `${ok} uploaded, ${failed} failed.`,
    );
    if (ok > 0) void load(true);
  };

  const startUpload = (list: ArrayLike<File> | null | undefined) => {
    const files = Array.from(list ?? []);
    if (!canUpload || files.length === 0) return;
    if (busy) {
      setNotice("Wait for the current upload to finish.");
      return;
    }
    const items: UploadItem[] = files.map((file) => ({
      key: nextKey.current++,
      file,
      status: "uploading",
    }));
    setUploads(items);
    void runUploads(items);
  };

  const retry = (item: UploadItem) => {
    if (busy) return;
    void runUploads([item]);
  };

  const download = async (doc: ProjectFile) => {
    setRowError(null);
    try {
      await openAsset(doc.id);
    } catch (err) {
      setRowError({
        id: doc.id,
        message: `Could not open ${doc.filename}: ${errorMessage(err, "try again")}`,
      });
    }
  };

  const view = async (doc: ProjectFile) => {
    setRowError(null);
    try {
      await viewAsset(doc.id);
    } catch (err) {
      setRowError({
        id: doc.id,
        message: `Could not view ${doc.filename}: ${errorMessage(err, "try again")}`,
      });
    }
  };

  const confirmDelete = async (doc: ProjectFile) => {
    setDeletingId(doc.id);
    setRowError(null);
    try {
      await deleteDocument(doc.id);
      setConfirmId(null);
      announce(`Deleted ${doc.filename}.`);
      await load(true);
    } catch (err) {
      setConfirmId(null);
      if (isStatus(err, 404)) {
        // A 404 on delete means gone, or not deletable by this person. The reloaded list tells which.
        const rows = await load(true);
        announce(
          rows?.some((d) => d.id === doc.id)
            ? "That file is gone or you can't delete it."
            : "That file was already removed.",
        );
      } else {
        setRowError({
          id: doc.id,
          message: isStatus(err, 403)
            ? `You don't have permission to delete ${doc.filename}.`
            : `Could not delete ${doc.filename}: ${errorMessage(err, "try again")}`,
        });
      }
    } finally {
      setDeletingId(null);
    }
  };

  const cancelConfirm = (id: string) => {
    setConfirmId(null);
    setTimeout(() => document.getElementById(`delete-${id}`)?.focus(), 0);
  };

  return (
    <section aria-labelledby="documents-tab-heading" className="app-card space-y-4">
      <h2 id="documents-tab-heading" className="app-h2 font-display">
        Documents
      </h2>

      <p className="app-text-sm app-muted rounded-md border border-app-line bg-app-canvas px-4 py-3">
        {!canUpload ? (
          role === "owner" ? (
            <>
              View or download project files here. To add or remove files, use{" "}
              <strong className="font-semibold">Edit</strong> until the client signs off. Voice
              notes and call recordings live here too, there is no separate Voice Records section.
            </>
          ) : (
            <>
              View or download project files here. Voice notes and call recordings live here too,
              there is no separate Voice Records section.
            </>
          )
        ) : (
          <>
            Upload any project file here — documents, images, and audio or video recordings. Any
            common format is accepted; voice notes and call recordings go here too, there is no
            separate Voice Records section. Use <strong className="font-semibold">View</strong> to
            open a file in a new tab, or <strong className="font-semibold">Download</strong> to save
            it to your device.
          </>
        )}
      </p>

      {canUpload ? (
        <div
          data-testid="documents-dropzone"
          role="group"
          aria-label="Upload documents"
          onDragEnter={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            startUpload(e.dataTransfer?.files);
          }}
          className={`flex flex-col items-center gap-2 rounded-md border-2 border-dashed p-4 text-center ${
            dragging ? "border-app-accent bg-app-accent-soft" : "border-app-line bg-app-canvas"
          }`}
        >
          <p className="app-text-sm app-muted">
            Drag files here, or choose them from your device. Up to 100 MB each.
          </p>
          <label htmlFor="documents-file-input" className="sr-only">
            Choose files to upload
          </label>
          <input
            ref={inputRef}
            id="documents-file-input"
            type="file"
            multiple
            className="sr-only"
            tabIndex={-1}
            disabled={busy}
            onChange={(e) => {
              startUpload(e.target.files);
              e.target.value = "";
            }}
          />
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
            className="min-h-10 min-w-6"
          >
            <Upload aria-hidden="true" />
            Choose files
          </Button>
        </div>
      ) : (
        <p className="app-text-sm app-muted">
          Viewers can view and download documents but cannot upload them.
        </p>
      )}

      {uploads.length > 0 ? (
        <ul className="space-y-1 app-text-sm">
          {uploads.map((u) => (
            <li key={u.key} className="flex flex-wrap items-center gap-2">
              <span className="break-all">
                {u.status === "uploading"
                  ? `${u.file.name} — Uploading…`
                  : u.status === "done"
                    ? `${u.file.name} — Uploaded`
                    : `${u.file.name} — Failed: ${u.error ?? "Upload failed"}`}
              </span>
              {u.status === "failed" && u.retryable ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  aria-label={`Retry ${u.file.name}`}
                  onClick={() => retry(u)}
                  className="min-h-9"
                >
                  Retry
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      <p
        ref={statusRef}
        role="status"
        aria-live="polite"
        tabIndex={-1}
        className="app-text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {notice}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="documents-kind" className="app-text-sm app-muted">
          Show
        </label>
        <select
          id="documents-kind"
          value={kind}
          onChange={(e) => setKind(e.target.value as FileKind | "")}
          className="min-h-9 rounded-md border border-app-line bg-app-surface px-2 app-text-sm"
        >
          {KIND_FILTERS.map((k) => (
            <option key={k.value} value={k.value}>
              {k.label}
            </option>
          ))}
        </select>
      </div>

      {state === "loading" ? (
        <div role="status" aria-busy="true" className="space-y-3">
          <p className="sr-only">Loading documents…</p>
          <div aria-hidden="true" className="space-y-3">
            <div className="app-skeleton h-14 w-full" />
            <div className="app-skeleton h-14 w-full" />
          </div>
        </div>
      ) : state === "error" ? (
        <div role="alert" className="flex flex-wrap items-center gap-2">
          <span className="text-destructive">{loadError}</span>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void load()}
            className="min-h-9"
          >
            Retry
          </Button>
        </div>
      ) : docs.length === 0 ? (
        <p className="app-muted rounded-md border border-dashed border-app-line px-4 py-6 text-center">
          No documents yet.
        </p>
      ) : (
        <ul className="divide-y divide-app-line rounded-md border border-app-line px-4">
          {docs.map((doc) => {
            const who = (doc.uploadedBy && names[doc.uploadedBy]) || doc.uploaderEmail || "unknown";
            const showDelete = !readOnly && canDeleteDocument(role, user?.id, doc);
            const confirming = confirmId === doc.id;
            return (
              <li
                key={doc.id}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="break-all font-medium">{doc.filename}</p>
                  <p className="app-text-sm app-muted">
                    {`${KIND_LABEL[doc.kind] ?? "Other"} · ${humanSize(doc.sizeBytes)} · Uploaded by ${who} · ${formatDate(doc.createdAt)}`}
                  </p>
                  {rowError?.id === doc.id ? (
                    <p role="alert" className="app-text-sm text-destructive">
                      {rowError.message}
                    </p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {confirming ? (
                    <>
                      <span className="app-text-sm">{`Delete ${doc.filename}? This cannot be undone.`}</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="destructive"
                        disabled={deletingId === doc.id}
                        aria-label={`Confirm delete ${doc.filename}`}
                        onClick={() => void confirmDelete(doc)}
                        className="min-h-9"
                      >
                        {deletingId === doc.id ? "Deleting…" : "Delete"}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        autoFocus
                        disabled={deletingId === doc.id}
                        onClick={() => cancelConfirm(doc.id)}
                        className="min-h-9"
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={`View ${doc.filename}`}
                        onClick={() => void view(doc)}
                        className="min-h-9"
                      >
                        <Eye aria-hidden="true" />
                        View
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        aria-label={`Download ${doc.filename}`}
                        onClick={() => void download(doc)}
                        className="min-h-9"
                      >
                        <Download aria-hidden="true" />
                        Download
                      </Button>
                      {showDelete ? (
                        <Button
                          id={`delete-${doc.id}`}
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${doc.filename}`}
                          onClick={() => {
                            setRowError(null);
                            setConfirmId(doc.id);
                          }}
                          className="min-h-9"
                        >
                          <Trash2 aria-hidden="true" />
                          Delete
                        </Button>
                      ) : null}
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
