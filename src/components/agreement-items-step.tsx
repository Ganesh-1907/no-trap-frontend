import { useRef, useState } from "react";
import { ExternalLink, Loader2, Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useConfirmDialog } from "@/components/confirm-dialog";
import { WizardField, wizardInputCls } from "@/components/wizard-page";
import { addItem, removeItem, type Section } from "@/lib/agreements";
import { openAsset, storeFiles } from "@/lib/api";

/** An agreement item as the API returns it. `created_at` is stamped by the server when the row is added. */
export type ItemRow = {
  id: string;
  section: Section;
  name: string;
  created_at: string;
  asset_id: string | null;
  /** Server status ("draft", "needs_changes", …, or the display form from a loaded agreement). */
  status?: string | undefined;
  /** Scope of Work items: the rich-text body (a TipTap doc), or null. */
  content?: unknown;
};

type Kind = "documents" | "voice" | "scope";

const KINDS: Record<
  Kind,
  { section: Section; heading: string; noun: string; accept?: string; needsFile: boolean; empty: string }
> = {
  documents: {
    section: "Documentation",
    heading: "Documents",
    noun: "document",
    accept: ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv,.png,.jpg,.jpeg",
    needsFile: true,
    empty: "No documents yet. Click Add document to upload one.",
  },
  voice: {
    section: "Voice Records",
    heading: "Voice Records",
    noun: "voice record",
    accept: "audio/*",
    needsFile: true,
    empty: "No voice records yet. Click Add voice record to upload one.",
  },
  scope: {
    section: "Scope of Work",
    heading: "Scope of Work",
    noun: "scope item",
    needsFile: false,
    empty: "No scope items yet. Click Add scope item to write one.",
  },
};

export const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const stripExt = (name: string) => name.replace(/\.[^.]+$/, "");

/** One wizard step: a table of items for a section, with an Add button. */
export function AgreementItemsStep({
  kind,
  agreementId,
  items,
  onAdded,
  onRemoved,
  compact = false,
}: {
  kind: Kind;
  agreementId: string;
  items: ItemRow[];
  onAdded: (rows: ItemRow[]) => void;
  onRemoved: (id: string) => void;
  /** Hide the heading (the surrounding accordion already has one). */
  compact?: boolean;
}) {
  const cfg = KINDS[kind];
  const rows = items.filter((i) => i.section === cfg.section);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const { ask, dialog: confirmDialog } = useConfirmDialog();

  function reset() {
    setTitle("");
    setFiles([]);
    setError(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (cfg.needsFile && files.length === 0) return setError(`Choose a file to upload.`);
    if (!cfg.needsFile && !title.trim()) return setError("Write a title for this scope item.");
    setBusy(true);
    const added: ItemRow[] = [];
    try {
      if (cfg.needsFile) {
        // One row per file. A typed title only applies when a single file is chosen.
        for (const file of files) {
          const [stored] = await storeFiles([file]);
          const name = (files.length === 1 && title.trim()) || stripExt(file.name);
          const res = (await addItem(agreementId, { section: cfg.section, name, assetId: stored?.assetId })) as { item: ItemRow };
          added.push(res.item);
        }
      } else {
        const res = (await addItem(agreementId, { section: cfg.section, name: title.trim() })) as { item: ItemRow };
        added.push(res.item);
      }
      onAdded(added);
      reset();
      setOpen(false);
    } catch (err) {
      if (added.length) onAdded(added); // keep what did get saved
      setError(err instanceof Error ? err.message : "Could not add this item");
    } finally {
      setBusy(false);
    }
  }

  function confirmRemove(row: ItemRow) {
    ask({
      title: `Remove "${row.name}"?`,
      confirmLabel: "Remove",
      destructive: true,
      onConfirm: () => void remove(row),
    });
  }

  async function remove(row: ItemRow) {
    setRemoving(row.id);
    try {
      await removeItem(agreementId, row.id);
      onRemoved(row.id);
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not remove this item");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <div className={`flex items-center gap-3 ${compact ? "justify-end" : "justify-between"}`}>
        {!compact && <h2 className="font-display text-xl font-bold text-foreground">{cfg.heading}</h2>}
        <button
          type="button"
          onClick={() => {
            reset();
            setOpen(true);
          }}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs transition hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" aria-hidden /> Add {cfg.noun}
        </button>
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-lg shadow-slate-900/10 dark:border-border dark:bg-card">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 bg-primary/10 font-bold text-slate-900 dark:border-border dark:bg-muted/30 dark:text-foreground">
                <th scope="col" className="w-12 px-4 py-3">#</th>
                <th scope="col" className="px-4 py-3">Title</th>
                <th scope="col" className="whitespace-nowrap px-4 py-3">Date &amp; Time</th>
                {cfg.needsFile && <th scope="col" className="whitespace-nowrap px-4 py-3">File</th>}
                <th scope="col" className="w-24 px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-border">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={cfg.needsFile ? 5 : 4} className="px-4 py-10 text-center text-muted-foreground">
                    {cfg.empty}
                  </td>
                </tr>
              ) : (
                rows.map((r, i) => (
                  <tr key={r.id} className="transition-colors hover:bg-primary/5">
                    <td className="px-4 py-3.5 font-mono text-slate-500">{i + 1}</td>
                    <td className="break-words px-4 py-3.5 font-semibold text-foreground">{r.name}</td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-slate-700 dark:text-muted-foreground">
                      {fmtDateTime(r.created_at)}
                    </td>
                    {cfg.needsFile && (
                      <td className="whitespace-nowrap px-4 py-3.5">
                        {r.asset_id ? (
                          <button
                            type="button"
                            onClick={() => void openAsset(r.asset_id!).catch((e) => window.alert(e instanceof Error ? e.message : "Could not open the file"))}
                            className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden /> Open
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    )}
                    <td className="px-4 py-3.5 text-center">
                      <button
                        type="button"
                        aria-label={`Remove ${r.name}`}
                        disabled={removing === r.id}
                        onClick={() => confirmRemove(r)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                      >
                        {removing === r.id ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (!busy) setOpen(o);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <form onSubmit={submit} className="space-y-5">
            <DialogHeader>
              <DialogTitle>Add {cfg.noun}</DialogTitle>
              <DialogDescription>The date and time are added automatically.</DialogDescription>
            </DialogHeader>

            <WizardField
              label="Title"
              required={!cfg.needsFile}
              {...(cfg.needsFile ? { hint: "Optional. Uses the file name if left empty." } : {})}
            >
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={cfg.needsFile ? `e.g. Signed ${cfg.noun}` : "e.g. Design 5 pages: Home, About, Services"}
                className={wizardInputCls}
                autoFocus
              />
            </WizardField>

            {cfg.needsFile && (
              <WizardField label="File" required hint="You can choose several files at once.">
                <input
                  ref={fileInput}
                  type="file"
                  multiple
                  {...(cfg.accept ? { accept: cfg.accept } : {})}
                  onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
                  className="block w-full text-sm text-foreground file:mr-3 file:rounded-lg file:border-0 file:bg-primary/10 file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-primary hover:file:bg-primary/15"
                />
              </WizardField>
            )}

            {error && (
              <p role="alert" className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive">
                {error}
              </p>
            )}

            <DialogFooter className="gap-2 sm:gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setOpen(false)}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-background px-5 text-sm font-semibold text-foreground transition hover:border-primary hover:text-primary disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-6 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
              >
                {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                Add
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      {confirmDialog}
    </div>
  );
}
