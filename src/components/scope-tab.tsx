import { useCallback, useEffect, useRef, useState } from "react";
import { appBtnPrimary, appBtnSmall } from "@/components/app-shell";
import { useProject } from "@/components/project-shell";
import { ScopePane, ScopeTabSkeleton, type ScopePaneApi } from "@/components/scope-pane";
import { canEditScope, createScope, listScopes, type Scope } from "@/lib/projects";

const DEFAULT_TITLE = "Untitled scope";

const messageOf = (err: unknown) =>
  err instanceof Error && err.message ? err.message : "Something went wrong";

const BTN = appBtnSmall;

type Load = { state: "loading" } | { state: "error"; message: string } | { state: "ready" };

/**
 * Scope of Work tab: a list of entries on the left, one entry (title + rich-text editor) on the right.
 * Owners and developers edit; clients and viewers get a read-only rendering without a toolbar or add/delete controls.
 */
export function ScopeTab({
  flushRef,
  readOnly = false,
}: {
  /** Optional: lets a wizard save the open entry before leaving the step. */
  flushRef?: { current: (() => Promise<boolean>) | null };
  /** Project view is read-only; edits go through the Edit page until the client signs off. */
  readOnly?: boolean;
} = {}) {
  const { project } = useProject();
  const editable = !readOnly && (project.myRole ? canEditScope(project.myRole) : false);

  const [load, setLoad] = useState<Load>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [scopes, setScopes] = useState<Scope[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const mounted = useRef(true);
  const paneApi = useRef<ScopePaneApi | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoad({ state: "loading" });
    listScopes(project.id).then(
      (list) => {
        if (cancelled) return;
        setScopes(list);
        setActiveId(list[0]?.id ?? null);
        setLoad({ state: "ready" });
      },
      (err: unknown) => {
        if (!cancelled) setLoad({ state: "error", message: messageOf(err) });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [project.id, attempt]);

  /** Save what the open entry has pending; false means it could not be saved (conflict, invalid title, network). */
  const settleOpenEntry = useCallback(
    async () => (paneApi.current ? paneApi.current.flush() : true),
    [],
  );

  useEffect(() => {
    if (!flushRef) return;
    flushRef.current = settleOpenEntry;
    return () => {
      flushRef.current = null;
    };
  }, [flushRef, settleOpenEntry]);

  const select = async (id: string) => {
    if (id === activeId) return;
    setNotice(null);
    const ok = await settleOpenEntry();
    if (ok && mounted.current) setActiveId(id);
  };

  const add = async () => {
    setNotice(null);
    setAdding(true);
    try {
      if (!(await settleOpenEntry())) return;
      const created = await createScope(project.id, DEFAULT_TITLE);
      if (!mounted.current) return;
      setScopes((prev) => [...prev, created]);
      setActiveId(created.id);
    } catch (err) {
      if (mounted.current) setNotice(`Couldn't add a scope: ${messageOf(err)}`);
    } finally {
      if (mounted.current) setAdding(false);
    }
  };

  const onSaved = useCallback((saved: Scope) => {
    if (mounted.current) setScopes((prev) => prev.map((s) => (s.id === saved.id ? saved : s)));
  }, []);

  const onDeleted = (id: string) => {
    if (!mounted.current) return;
    const index = scopes.findIndex((s) => s.id === id);
    const rest = scopes.filter((s) => s.id !== id);
    setScopes(rest);
    setActiveId((rest[index] ?? rest[index - 1] ?? null)?.id ?? null);
  };

  const active = scopes.find((s) => s.id === activeId) ?? null;

  return (
    <section aria-labelledby="scope-tab-heading" className="app-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="scope-tab-heading" className="app-h2 font-display">
          Scope of Work
        </h2>
        {editable && load.state === "ready" && scopes.length > 0 ? (
          <button type="button" className={BTN} onClick={() => void add()} disabled={adding}>
            Add scope
          </button>
        ) : null}
      </div>

      {notice ? (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {notice}
        </p>
      ) : null}

      {load.state === "loading" ? <ScopeTabSkeleton /> : null}

      {load.state === "error" ? (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center gap-3 text-sm text-destructive"
        >
          <p>Couldn't load the scope of work: {load.message}</p>
          <button type="button" className={BTN} onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : null}

      {load.state === "ready" && scopes.length === 0 ? (
        <div className="mt-4">
          <p className="app-muted">No scope of work yet.</p>
          {editable ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className="app-muted text-sm">
                Add the first part of the work to describe what will be built.
              </p>
              <button
                type="button"
                className={appBtnPrimary}
                onClick={() => void add()}
                disabled={adding}
              >
                Add scope
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {load.state === "ready" && scopes.length > 0 ? (
        <div className="mt-4 grid gap-4 md:grid-cols-[14rem_minmax(0,1fr)]">
          <nav aria-label="Scopes">
            <ul className="flex flex-wrap gap-1 md:flex-col md:flex-nowrap">
              {scopes.map((s) => (
                <li key={s.id} className="min-w-0">
                  <button
                    type="button"
                    aria-current={s.id === activeId ? "true" : undefined}
                    onClick={() => void select(s.id)}
                    className="min-h-9 w-full break-words rounded-md border border-transparent px-3 py-1.5 text-left text-sm text-app-ink hover:bg-app-accent-soft focus-visible:outline-2 focus-visible:outline-app-accent aria-[current=true]:border-app-line aria-[current=true]:bg-app-accent-soft aria-[current=true]:font-semibold"
                  >
                    {s.title}
                  </button>
                </li>
              ))}
            </ul>
          </nav>
          {active ? (
            <ScopePane
              key={active.id}
              agreementId={project.id}
              initial={active}
              editable={editable}
              apiRef={paneApi}
              onSaved={onSaved}
              onDeleted={onDeleted}
            />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
