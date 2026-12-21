import { Suspense, lazy, useEffect, useId, useRef, useState, type MutableRefObject } from "react";
import { CheckCircle2, Loader2, Lock, Plus, Trash2 } from "lucide-react";
import type { ItemRow } from "@/components/agreement-items-step";
import { useConfirmDialog } from "@/components/confirm-dialog";
import { EditorSkeleton } from "@/components/scope-pane";
import { addItem, removeItem, replaceItem } from "@/lib/agreements";
import { loadScopeEditor } from "@/lib/scope-editor-chunk";
import { isEmptyDoc } from "@/lib/scope-doc";

// TipTap is its own chunk (see scope-editor-chunk); the cards render at once and each editor replaces its skeleton.
const ScopeEditor = lazy(loadScopeEditor);

const SECTION = "Scope of Work" as const;
const AUTOSAVE_MS = 800;

/** What the wizard needs before it leaves the step: save every pending edit. `false` = something could not be saved. */
export type ScopeItemsApi = { flush: () => Promise<boolean> };

type CardApi = { flush: () => Promise<boolean> };

/** A card on screen. `key` stays the same when a new card is first saved and gets its `id`, so the editor keeps focus. */
type Card = { key: string; id: string | null };

/** Draft and flagged items can be edited; anything sent for review, approved or saved is locked. */
const isEditable = (status: string | undefined) => {
  const s = (status ?? "draft").toLowerCase().replace(/\s+/g, "_");
  return s === "draft" || s === "needs_changes" || s === "awaiting_review";
};

const messageOf = (err: unknown) =>
  err instanceof Error && err.message ? err.message : "Could not save";

let draftSeq = 0;

/**
 * Wizard step: the Scope of Work as a list of cards, each a title plus a rich-text body. "Add scope item" appends a
 * card; edits save on their own a moment after typing stops, and `apiRef.flush()` saves whatever is pending.
 */
export function ScopeItemsStep({
  agreementId,
  items,
  onAdded,
  onUpdated,
  onRemoved,
  apiRef,
}: {
  agreementId: string;
  items: ItemRow[];
  onAdded: (rows: ItemRow[]) => void;
  onUpdated: (row: ItemRow) => void;
  onRemoved: (id: string) => void;
  apiRef: MutableRefObject<ScopeItemsApi | null>;
}) {
  const rows = items.filter((i) => i.section === SECTION);
  const [cards, setCards] = useState<Card[]>(() => rows.map((r) => ({ key: r.id, id: r.id })));
  const cardApis = useRef(new Map<string, CardApi>());
  const [focusKey, setFocusKey] = useState<string | null>(null);

  // Items that arrive after the first render (the project finished loading) get a card too.
  useEffect(() => {
    setCards((prev) => {
      const known = new Set(prev.map((c) => c.id));
      const missing = rows.filter((r) => !known.has(r.id));
      return missing.length ? [...prev, ...missing.map((r) => ({ key: r.id, id: r.id }))] : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  useEffect(() => {
    apiRef.current = {
      flush: async () => {
        const results = await Promise.all([...cardApis.current.values()].map((c) => c.flush()));
        return results.every(Boolean);
      },
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef]);

  const addCard = () => {
    const key = `draft-${++draftSeq}`;
    setCards((prev) => [...prev, { key, id: null }]);
    setFocusKey(key);
  };

  return (
    <div className="flex flex-1 flex-col">
      <div>
        <h2 className="font-display text-xl font-bold text-foreground">Scope of Work</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Add one scope item per part of the work. Give each a title and describe it below. Changes
          save automatically.
        </p>
      </div>

      <div className="mt-5 space-y-5">
        {cards.length === 0 ? (
          <div className="rounded-xl border border-dashed border-app-line bg-app-surface px-4 py-10 text-center text-muted-foreground">
            No scope items yet. Click Add scope item to write one.
          </div>
        ) : (
          cards.map((card, i) => (
            <ScopeItemCard
              key={card.key}
              index={i}
              agreementId={agreementId}
              row={card.id ? (rows.find((r) => r.id === card.id) ?? null) : null}
              autoFocus={focusKey === card.key}
              register={(api) => {
                if (api) cardApis.current.set(card.key, api);
                else cardApis.current.delete(card.key);
              }}
              onCreated={(row) => {
                setCards((prev) =>
                  prev.map((c) => (c.key === card.key ? { ...c, id: row.id } : c)),
                );
                onAdded([row]);
              }}
              onUpdated={onUpdated}
              onRemoved={(id) => {
                setCards((prev) => prev.filter((c) => c.key !== card.key));
                if (id) onRemoved(id);
              }}
            />
          ))
        )}
      </div>

      <div className="mt-5 flex justify-center">
        <button
          type="button"
          onClick={addCard}
          className="inline-flex h-10 items-center gap-2 rounded-lg border border-dashed border-primary/60 bg-primary/5 px-5 text-sm font-semibold text-primary transition hover:bg-primary/10"
        >
          <Plus className="h-4 w-4" aria-hidden /> Add scope item
        </button>
      </div>
    </div>
  );
}

type SaveState = "idle" | "saving" | "saved" | "unsaved" | "error";

function ScopeItemCard({
  index,
  agreementId,
  row,
  autoFocus,
  register,
  onCreated,
  onUpdated,
  onRemoved,
}: {
  index: number;
  agreementId: string;
  row: ItemRow | null;
  autoFocus: boolean;
  register: (api: CardApi | null) => void;
  onCreated: (row: ItemRow) => void;
  onUpdated: (row: ItemRow) => void;
  onRemoved: (id: string | null) => void;
}) {
  const titleId = useId();
  const errorId = `${titleId}-error`;
  const editable = row ? isEditable(row.status) : true;
  const label = `Scope ${index + 1}`;
  const labelRef = useRef(label);
  labelRef.current = label;

  const [title, setTitle] = useState(row?.name ?? "");
  const [content, setContent] = useState<unknown>(row?.content ?? null);
  const [state, setState] = useState<SaveState>(row ? "saved" : "idle");
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const { ask, dialog: confirmDialog } = useConfirmDialog();

  // The save logic reads refs so a timer or an in-flight save never sees a stale copy.
  const idRef = useRef<string | null>(row?.id ?? null);
  const draft = useRef({ title: row?.name ?? "", content: (row?.content ?? null) as unknown });
  const rev = useRef(0); // bumped on each edit
  const savedRev = useRef(0);
  const chain = useRef<Promise<boolean>>(Promise.resolve(true));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const titleInput = useRef<HTMLInputElement>(null);
  const callbacks = useRef({ onCreated, onUpdated });
  callbacks.current = { onCreated, onUpdated };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    if (autoFocus) titleInput.current?.focus();
  }, [autoFocus]);

  /** Save the latest draft if it changed since the last save. Saves run one after another. */
  const saveNow = (): Promise<boolean> => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    chain.current = chain.current.then(async () => {
      if (rev.current === savedRev.current) return true;
      const target = rev.current;
      const name = draft.current.title.trim();
      const body = draft.current.content;
      if (!name) {
        // A blank new card with nothing written is simply not saved.
        if (!idRef.current && isEmptyDoc(body)) return true;
        if (mounted.current) {
          setError(`Give ${labelRef.current.toLowerCase()} a title so it can be saved.`);
          setState("unsaved");
        }
        return false;
      }
      if (mounted.current) setState("saving");
      try {
        if (!idRef.current) {
          const res = (await addItem(agreementId, {
            section: SECTION,
            name,
            content: isEmptyDoc(body) ? undefined : body,
          })) as { item: ItemRow };
          idRef.current = res.item.id;
          callbacks.current.onCreated(res.item);
        } else {
          const res = (await replaceItem(agreementId, idRef.current, {
            name,
            // An emptied editor still sends its (empty) doc, so clearing the details is saved too.
            content: body ?? undefined,
          })) as { item: ItemRow };
          callbacks.current.onUpdated(res.item);
        }
        savedRev.current = target;
        if (mounted.current) {
          setError(null);
          setState(rev.current === target ? "saved" : "unsaved");
        }
        return true;
      } catch (err) {
        if (mounted.current) {
          setError(messageOf(err));
          setState("error");
        }
        return false;
      }
    });
    return chain.current;
  };

  useEffect(() => {
    register({ flush: saveNow });
    return () => register(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const edited = () => {
    rev.current += 1;
    setState("unsaved");
    setError(null);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveNow(), AUTOSAVE_MS);
  };

  const remove = async () => {
    if (timer.current) clearTimeout(timer.current);
    setRemoving(true);
    try {
      await chain.current; // let a save in flight finish, so a just-created item is removed too
      const id = idRef.current;
      if (id) await removeItem(agreementId, id);
      rev.current = savedRev.current; // nothing left to save
      onRemoved(id);
    } catch (err) {
      if (mounted.current) {
        setRemoving(false);
        setError(err instanceof Error ? err.message : "Could not remove this item");
      }
    }
  };

  const confirmRemove = () => {
    const name = title.trim();
    if (!idRef.current && !name && isEmptyDoc(draft.current.content)) {
      rev.current = savedRev.current;
      onRemoved(null);
      return;
    }
    ask({
      title: name ? `Remove "${name}"?` : `Remove ${label.toLowerCase()}?`,
      confirmLabel: "Remove",
      destructive: true,
      onConfirm: () => void remove(),
    });
  };

  const status =
    state === "saving" ? (
      <span className="inline-flex items-center gap-1.5 text-app-muted">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Saving…
      </span>
    ) : state === "saved" ? (
      <span className="inline-flex items-center gap-1.5 text-emerald-600">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> Saved
      </span>
    ) : state === "unsaved" ? (
      <span className="text-app-muted">Unsaved changes</span>
    ) : state === "error" ? (
      <span className="text-destructive">Couldn't save</span>
    ) : null;

  return (
    <section
      aria-label={label}
      className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-sm dark:border-border dark:bg-card"
    >
      <header className="flex items-center justify-between gap-3 border-b border-slate-200/80 bg-primary/10 px-4 py-2.5 dark:border-border dark:bg-muted/30">
        <span className="font-display text-sm font-bold text-foreground">{label}</span>
        <div className="flex items-center gap-3 text-xs font-medium">
          {editable ? (
            <span role="status" aria-live="polite">
              {status}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-app-muted">
              <Lock className="h-3.5 w-3.5" aria-hidden /> Sent for review
            </span>
          )}
          {editable ? (
            <button
              type="button"
              aria-label={`Remove ${label}`}
              disabled={removing}
              onClick={confirmRemove}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 transition hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
            >
              {removing ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              ) : (
                <Trash2 className="h-4 w-4" aria-hidden />
              )}
            </button>
          ) : null}
        </div>
      </header>

      <div className="space-y-3 p-4">
        <div className="space-y-1.5">
          <label htmlFor={titleId} className="text-sm font-semibold text-foreground">
            Title <span className="text-destructive">*</span>
          </label>
          <input
            id={titleId}
            ref={titleInput}
            value={title}
            readOnly={!editable}
            maxLength={300}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            placeholder="e.g. Design 5 pages: Home, About, Services"
            onChange={(e) => {
              setTitle(e.target.value);
              draft.current.title = e.target.value;
              edited();
            }}
            onBlur={() => void saveNow()}
            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground shadow-xs outline-none transition read-only:bg-muted/40 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20"
          />
        </div>

        <div className="space-y-1.5">
          <span className="text-sm font-semibold text-foreground">Details</span>
          <Suspense fallback={<EditorSkeleton />}>
            <ScopeEditor
              value={content}
              editable={editable}
              label={`${label} details`}
              onChange={(doc) => {
                setContent(doc);
                draft.current.content = doc;
                edited();
              }}
            />
          </Suspense>
        </div>

        {error ? (
          <p
            id={errorId}
            role="alert"
            className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive"
          >
            {error}
          </p>
        ) : null}
      </div>
      {confirmDialog}
    </section>
  );
}
