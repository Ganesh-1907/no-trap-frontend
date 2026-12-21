import { useBlocker } from "@tanstack/react-router";
import { Suspense, lazy, useEffect, useId, useRef, useState, type MutableRefObject } from "react";
import { appBtnPrimary, appBtnSmall } from "@/components/app-shell";
import { loadScopeEditor } from "@/lib/scope-editor-chunk";
import { AUTOSAVE_MS, validateTitle } from "@/lib/scope-draft";
import { ScopeConflictError, deleteScope, saveScope, type Scope } from "@/lib/projects";

// The editor is a separate chunk: the pane (title, save state, conflict handling) renders at once and the editor
// replaces its skeleton when the code arrives.
const ScopeEditor = lazy(loadScopeEditor);

const bar = "app-skeleton";

/** Placeholder with the editor's shape: a toolbar strip above a page of text lines. */
export function EditorSkeleton({ label = "Loading editor…" }: { label?: string }) {
  return (
    <div role="status" aria-busy="true" aria-label={label} className="space-y-3">
      <div data-skeleton="toolbar" className={`${bar} h-10 w-full`} />
      <div
        data-skeleton="page"
        className="space-y-3 rounded-md border border-app-line bg-app-surface p-4"
      >
        <div className={`${bar} h-4 w-2/3`} />
        <div className={`${bar} h-4 w-full`} />
        <div className={`${bar} h-4 w-5/6`} />
        <div className={`${bar} h-4 w-1/2`} />
        <div className={`${bar} h-24 w-full`} />
      </div>
    </div>
  );
}

/** Placeholder for the whole Scope tab body while the list loads: entry list beside a title and the editor shape. */
export function ScopeTabSkeleton() {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label="Loading scope of work…"
      className="mt-4 grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]"
    >
      <div className="space-y-2" aria-hidden="true">
        <div className={`${bar} h-8 w-full`} />
        <div className={`${bar} h-8 w-full`} />
        <div className={`${bar} h-8 w-2/3`} />
      </div>
      <div className="space-y-3" aria-hidden="true">
        <div className={`${bar} h-10 w-2/3`} />
        <div data-skeleton="toolbar" className={`${bar} h-10 w-full`} />
        <div
          data-skeleton="page"
          className="space-y-3 rounded-md border border-app-line bg-app-surface p-4"
        >
          <div className={`${bar} h-4 w-2/3`} />
          <div className={`${bar} h-4 w-full`} />
          <div className={`${bar} h-4 w-5/6`} />
          <div className={`${bar} h-24 w-full`} />
        </div>
      </div>
    </div>
  );
}

/** What the list needs from an open entry: save what is pending (true = nothing is left unsaved) and drop local edits. */
export type ScopePaneApi = {
  flush: () => Promise<boolean>;
};

type SaveState = "saved" | "saving" | "unsaved" | "error" | "conflict";

const STATUS_TEXT: Record<SaveState, string> = {
  saved: "Saved",
  saving: "Saving…",
  unsaved: "Unsaved changes",
  error: "Couldn't save",
  conflict: "Someone else changed this",
};

const messageOf = (err: unknown) =>
  err instanceof Error && err.message ? err.message : "Something went wrong";

const BTN = appBtnSmall;
const BTN_PRIMARY = appBtnPrimary;

type Props = {
  agreementId: string;
  /**
   * The entry as the list last knew it. Read once when the pane opens (the list gives each entry its own pane, keyed by
   * id); afterwards the pane keeps its own copy and reports saves through `onSaved`.
   */
  initial: Scope;
  editable: boolean;
  apiRef: MutableRefObject<ScopePaneApi | null>;
  onSaved: (scope: Scope) => void;
  onDeleted: (id: string) => void;
};

export function ScopePane({ agreementId, initial, editable, apiRef, onSaved, onDeleted }: Props) {
  const titleId = useId();
  const titleErrorId = `${titleId}-error`;

  // What is on screen.
  const [title, setTitle] = useState(initial.title);
  const [content, setContent] = useState<unknown>(initial.content);
  const [editorKey, setEditorKey] = useState(0);
  const [status, setStatus] = useState<SaveState>("saved");
  const [conflict, setConflict] = useState<Scope | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  // What the save logic reads. These are refs, not state, so a timer or an in-flight save never sees a stale copy.
  const mounted = useRef(true);
  const server = useRef<Scope>(initial); // the latest version the server told us about
  const draft = useRef({ title: initial.title, content: initial.content });
  const dirty = useRef({ title: false, content: false });
  const rev = useRef({ title: 0, content: 0 }); // bumped on every local edit, to tell "saved what I sent" from "typed since"
  const conflictRef = useRef<Scope | null>(null);
  const failedRef = useRef(false); // the last save failed for a reason other than a conflict
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queue = useRef<Promise<boolean>>(Promise.resolve(true)); // saves run one after another, never two at once
  const rootRef = useRef<HTMLDivElement>(null);
  const blockerRef = useRef<{ status: string; proceed?: (() => void) | undefined } | null>(null);
  const callbacks = useRef({ agreementId, onSaved, onDeleted });
  useEffect(() => {
    callbacks.current = { agreementId, onSaved, onDeleted };
  });

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  const show = (fn: () => void) => {
    if (mounted.current) fn();
  };
  const pending = () =>
    dirty.current.content || (dirty.current.title && validateTitle(draft.current.title) === null);
  const unsaved = () => dirty.current.title || dirty.current.content;

  const runSave = async (): Promise<boolean> => {
    clearTimer();
    if (conflictRef.current) return false; // wait for the person to choose
    const sendTitle = dirty.current.title && validateTitle(draft.current.title) === null;
    const sendContent = dirty.current.content;
    if (!sendTitle && !sendContent) return !unsaved();

    const sent = { title: rev.current.title, content: rev.current.content };
    const patch: { title?: string; content?: unknown; baseVersion: number } = {
      baseVersion: server.current.version,
    };
    if (sendTitle) patch.title = draft.current.title.trim();
    if (sendContent) patch.content = draft.current.content;

    show(() => setStatus("saving"));
    try {
      const saved = await saveScope(callbacks.current.agreementId, server.current.id, patch);
      server.current = saved;
      // Anything typed while the request was out stays pending.
      if (sendTitle && rev.current.title === sent.title) dirty.current.title = false;
      if (sendContent && rev.current.content === sent.content) dirty.current.content = false;
      failedRef.current = false;
      callbacks.current.onSaved(saved);
      show(() => {
        setSaveError(null);
        setStatus(unsaved() ? "unsaved" : "saved");
      });
      // Everything is saved now, so a leave prompt that was waiting on the problem has nothing left to ask.
      if (!unsaved() && blockerRef.current?.status === "blocked") blockerRef.current.proceed?.();
      return !unsaved();
    } catch (err) {
      if (err instanceof ScopeConflictError) {
        conflictRef.current = err.current;
        show(() => {
          setConflict(err.current);
          setStatus("conflict");
        });
      } else {
        failedRef.current = true;
        show(() => {
          setSaveError(messageOf(err));
          setStatus("error");
        });
      }
      return false;
    }
  };

  const save = (): Promise<boolean> => {
    const next = queue.current.then(runSave, runSave);
    queue.current = next;
    return next;
  };
  const schedule = () => {
    clearTimer();
    timer.current = setTimeout(() => {
      timer.current = null;
      void save();
    }, AUTOSAVE_MS);
  };

  const edited = () => {
    if (conflictRef.current) return; // keep the conflict status; nothing is sent until it is resolved
    failedRef.current = false; // a new edit gets a fresh attempt
    setSaveError(null);
    if (!unsaved()) {
      // e.g. the title was typed back to what the server has: nothing to send.
      clearTimer();
      setStatus("saved");
      return;
    }
    setStatus("unsaved");
    schedule();
  };

  const onTitleChange = (value: string) => {
    setTitle(value);
    draft.current.title = value;
    dirty.current.title = value.trim() !== server.current.title;
    rev.current.title += 1;
    edited();
  };

  const onContentChange = (doc: unknown) => {
    setContent(doc);
    draft.current.content = doc;
    dirty.current.content = true;
    rev.current.content += 1;
    edited();
  };

  const loadLatest = () => {
    const theirs = conflictRef.current;
    if (!theirs) return;
    clearTimer();
    conflictRef.current = null;
    server.current = theirs;
    draft.current = { title: theirs.title, content: theirs.content };
    dirty.current = { title: false, content: false };
    rev.current = { title: rev.current.title + 1, content: rev.current.content + 1 };
    failedRef.current = false;
    setSaveError(null);
    setConflict(null);
    setTitle(theirs.title);
    setContent(theirs.content);
    setEditorKey((k) => k + 1);
    setStatus("saved");
    callbacks.current.onSaved(theirs);
  };

  const keepMine = () => {
    const theirs = conflictRef.current;
    if (!theirs) return;
    conflictRef.current = null;
    server.current = theirs; // save on top of their version...
    // ...sending only what this person actually changed. A part they did not touch takes their version, so their
    // rename or edit is not overwritten by a stale copy.
    if (!dirty.current.title) {
      draft.current.title = theirs.title;
      setTitle(theirs.title);
    }
    if (!dirty.current.content) {
      draft.current.content = theirs.content;
      setContent(theirs.content);
      setEditorKey((k) => k + 1);
    }
    setConflict(null);
    if (!unsaved()) {
      callbacks.current.onSaved(theirs);
      setStatus("saved");
      return;
    }
    void save();
  };

  const confirmDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteScope(callbacks.current.agreementId, server.current.id);
      clearTimer();
      dirty.current = { title: false, content: false }; // nothing left to save for an entry that is gone
      callbacks.current.onDeleted(server.current.id);
    } catch (err) {
      show(() => {
        setDeleteError(messageOf(err));
        setConfirming(false);
        setDeleting(false);
      });
    }
  };

  // Let the list ask this pane to save before it switches away.
  useEffect(() => {
    const api: ScopePaneApi = { flush: save };
    apiRef.current = api;
    return () => {
      if (apiRef.current === api) apiRef.current = null;
    };
  });

  // Leaving (another entry, another tab): stop the timer and send what is pending once, without touching state.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimer();
      if (!conflictRef.current && pending()) void save();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Leaving with text that is not saved: ask the browser (reload/close) and the router (other tab/page).
  const guarded = editable && status !== "saved";
  useEffect(() => {
    if (!guarded) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!unsaved()) return;
      event.preventDefault();
      event.returnValue = ""; // required by some browsers to show their own prompt
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [guarded]);

  const blocker = useBlocker({
    shouldBlockFn: async () => {
      if (!unsaved()) return false;
      const plainDraft =
        !conflictRef.current && !failedRef.current && validateTitle(draft.current.title) === null;
      // A plain draft is just saved on the way out; only a problem (conflict, failure, bad title) needs the person.
      if (plainDraft && (await save())) return false;
      return true;
    },
    enableBeforeUnload: false,
    disabled: !guarded,
    withResolver: true,
  });

  blockerRef.current = blocker;

  /** Stay on the entry: close the prompt and put the cursor back in the editor. */
  const stay = () => {
    blocker.reset?.();
    setTimeout(() => {
      rootRef.current?.querySelector<HTMLElement>('[aria-label="Scope content"]')?.focus();
    }, 0);
  };

  const discardAndLeave = () => {
    clearTimer();
    dirty.current = { title: false, content: false };
    conflictRef.current = null;
    blocker.proceed?.();
  };

  if (!editable) {
    return (
      <div className="min-w-0">
        <h3 className="app-h3 break-words">{initial.title}</h3>
        <div className="mt-3">
          <Suspense fallback={<EditorSkeleton />}>
            <ScopeEditor value={content} editable={false} onChange={() => {}} label="Scope content" />
          </Suspense>
        </div>
      </div>
    );
  }

  const titleError = validateTitle(title);

  const leaveReason = conflictRef.current
    ? "Someone else changed this scope, so your text has not been saved."
    : validateTitle(draft.current.title)
      ? "The title is not valid, so your changes have not been saved."
      : failedRef.current
        ? "The last save failed, so your changes have not been saved."
        : "Your changes have not been saved.";

  return (
    <div className="min-w-0" ref={rootRef}>
      {blocker.status === "blocked" ? (
        <div
          role="alertdialog"
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            stay();
          }}
          aria-labelledby={`${titleId}-leave-title`}
          aria-describedby={`${titleId}-leave-text`}
          className="mb-3 rounded-md border border-app-line bg-app-accent-soft p-3 text-sm text-app-ink"
        >
          <p id={`${titleId}-leave-title`} className="font-medium">
            Leave without saving?
          </p>
          <p id={`${titleId}-leave-text`} className="mt-1">
            {leaveReason}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={BTN_PRIMARY} onClick={stay} autoFocus>
              Stay
            </button>
            <button type="button" className={BTN} onClick={discardAndLeave}>
              Leave and discard changes
            </button>
          </div>
        </div>
      ) : null}
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex min-w-0 basis-full flex-col gap-1 sm:flex-1 sm:basis-0">
          <label htmlFor={titleId} className="text-sm font-medium text-app-muted">
            Scope title
          </label>
          <input
            id={titleId}
            type="text"
            value={title}
            autoComplete="off"
            aria-invalid={titleError ? true : undefined}
            aria-describedby={titleError ? titleErrorId : undefined}
            onChange={(e) => onTitleChange(e.target.value)}
            className="min-h-11 w-full rounded-md border border-app-line bg-app-surface px-3 text-base text-app-ink"
          />
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className={BTN_PRIMARY} onClick={() => void save()}>
            Save
          </button>
          <button
            type="button"
            className={BTN}
            onClick={() => setConfirming(true)}
            disabled={confirming || deleting}
          >
            Delete scope
          </button>
        </div>
      </div>
      {titleError ? (
        <p id={titleErrorId} className="mt-1 text-sm text-destructive">
          {titleError}
        </p>
      ) : null}

      <p role="status" aria-live="polite" className="app-muted mt-2 text-sm">
        {STATUS_TEXT[status]}
      </p>

      {saveError ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          Couldn't save: {saveError}
        </p>
      ) : null}

      {confirming ? (
        <div
          role="group"
          aria-label="Confirm delete"
          className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-app-line p-2"
        >
          <p className="text-sm text-app-ink">
            Delete “{server.current.title}”? This cannot be undone.
          </p>
          <button
            type="button"
            className={BTN}
            onClick={() => void confirmDelete()}
            disabled={deleting}
          >
            Confirm delete
          </button>
          <button
            type="button"
            className={BTN}
            onClick={() => setConfirming(false)}
            disabled={deleting}
            autoFocus
          >
            Cancel
          </button>
        </div>
      ) : null}
      {deleteError ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          Couldn't delete this scope: {deleteError}
        </p>
      ) : null}

      {conflict ? (
        <div
          role="alert"
          className="mt-3 rounded-md border border-app-line bg-app-accent-soft p-3 text-sm text-app-ink"
        >
          <p>
            Someone else saved this scope while you were editing
            {conflict.updatedBy ? ` (${conflict.updatedBy.name})` : ""}. Your text is still here and
            has not been saved.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" className={BTN} onClick={loadLatest}>
              Load latest
            </button>
            <button type="button" className={BTN} onClick={keepMine}>
              Keep mine and overwrite
            </button>
          </div>
        </div>
      ) : null}

      <div className="mt-3">
        <Suspense fallback={<EditorSkeleton />}>
          <ScopeEditor
            key={editorKey}
            value={content}
            editable
            onChange={onContentChange}
            label="Scope content"
          />
        </Suspense>
      </div>
    </div>
  );
}
