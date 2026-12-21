import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  Eye,
  Loader2,
  MessageSquare,
  MoreVertical,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
} from "lucide-react";
import { AuthRequired, SiteShell } from "@/components/site";
import { ActionLink, DirectoryPage, phaseOf } from "@/components/workspace";
import { useConfirmDialog } from "@/components/confirm-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  deleteAgreement,
  listAgreements,
  setAgreementStatus,
  useSessionUser,
  type Agreement,
} from "@/lib/agreements";
import { roleBadgeLabel } from "@/lib/projects";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/projects/")({
  head: () =>
    pageHead({
      title: "Projects — NoTrap",
      description: "Every project you are part of, in one place.",
      path: "/projects",
      noindex: true,
    }),
  component: ProjectsPage,
});

type SortField = "id" | "title" | "other" | "start" | "items" | "status" | "activity";
type RoleFilter = "all" | "provider" | "client";

const PAGE_SIZE = 10;

const fmtDate = (ms: number | undefined) =>
  ms
    ? new Date(ms).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })
    : "—";
const fmtShort = (ms: number) =>
  new Date(ms).toLocaleDateString("en-US", { day: "numeric", month: "short" });

/** The signed-in person is on the client side of this project, or on the provider side (owner and team). */
const isClientSide = (a: Agreement) => a.myRole === "client";

/** The other party, as seen by the signed-in person. */
function otherParty(a: Agreement) {
  return isClientSide(a)
    ? { name: a.providerName, email: a.providerEmail, phone: a.providerPhone, label: "Provider" }
    : { name: a.clientName, email: a.clientEmail, phone: a.clientPhone, label: "Client" };
}

/** The latest thing that happened, as far as the list knows. */
function lastActivity(a: Agreement): { at: number; label: string } {
  if (a.providerApprovedAt) return { at: a.providerApprovedAt, label: "Countersigned" };
  if (a.clientApprovedAt) return { at: a.clientApprovedAt, label: "Client approved" };
  return { at: a.createdAt, label: a.status === "Draft" ? "Created" : "Updated" };
}

function statusView(a: Agreement): { text: string; cls: string } {
  const p = phaseOf(a);
  if (a.status === "Approved")
    return { text: "Active / Approved", cls: "font-semibold text-success" };
  if (a.status === "Cancelled") return { text: "Cancelled", cls: "font-medium text-rose-600" };
  if (a.status === "Waiting for client")
    return { text: "Sent to client", cls: "font-medium text-amber-600 dark:text-amber-400" };
  if (p.tone === "warn" || p.tone === "danger" || p.tone === "info")
    return { text: p.label, cls: "font-medium text-amber-600 dark:text-amber-400" };
  return { text: p.label, cls: "text-slate-700 dark:text-muted-foreground" };
}

/** It is the signed-in person's move (same rule as the old dashboards' "Your turn"). */
function needsMyAction(a: Agreement): boolean {
  if (a.myRole === "developer" || a.myRole === "viewer") return false;
  const w = phaseOf(a).waitingOn;
  return w !== null && w === (isClientSide(a) ? "client" : "provider");
}

const EMPTY_FILTERS = { query: "", role: "all" as RoleFilter, status: "all" };

function ProjectsPage() {
  const { user, ready } = useSessionUser();
  const [rows, setRows] = useState<Agreement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { ask, dialog: confirmDialog } = useConfirmDialog();

  // What is typed in the filter bar, and what was last applied to the table.
  const [draft, setDraft] = useState(EMPTY_FILTERS);
  const [applied, setApplied] = useState(EMPTY_FILTERS);
  const [sortField, setSortField] = useState<SortField>("start");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    listAgreements()
      .then((all) => {
        if (!cancelled) setRows(all);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Could not load your projects");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const filtered = useMemo(() => {
    const q = applied.query.trim().toLowerCase();
    const key = (a: Agreement): string | number => {
      switch (sortField) {
        case "id":
          return a.id;
        case "title":
          return a.title.toLowerCase();
        case "other":
          return otherParty(a).name.toLowerCase();
        case "items":
          return a.itemCount;
        case "status":
          return statusView(a).text;
        case "activity":
          return lastActivity(a).at;
        default:
          return a.createdAt;
      }
    };
    return rows
      .filter((a) => {
        const other = otherParty(a);
        const haystack = [a.id, a.title, other.name, other.email, other.phone ?? ""];
        if (q && !haystack.some((v) => v.toLowerCase().includes(q))) return false;
        if (applied.role === "client" && !isClientSide(a)) return false;
        if (applied.role === "provider" && isClientSide(a)) return false;
        if (applied.status !== "all" && a.status !== applied.status) return false;
        return true;
      })
      .sort((x, y) => {
        const a = key(x);
        const b = key(y);
        const diff =
          typeof a === "number" && typeof b === "number"
            ? a - b
            : String(a).localeCompare(String(b));
        return sortOrder === "asc" ? diff : -diff;
      });
  }, [rows, applied, sortField, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function applyFilters() {
    setApplied(draft);
    setPage(1);
  }
  function clearAll() {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
  }
  function handleSort(field: SortField) {
    if (sortField === field) setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    else {
      setSortField(field);
      setSortOrder(field === "start" || field === "activity" ? "desc" : "asc");
    }
  }
  function flash(text: string) {
    setNotice(text);
    setTimeout(() => setNotice(null), 2500);
  }
  function copy(text: string, label: string) {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
      flash(`Copied ${label}!`);
    }
  }
  async function doDelete(a: Agreement) {
    try {
      await deleteAgreement(a.id);
      setRows((prev) => prev.filter((r) => r.id !== a.id));
      flash(`Deleted ${a.id}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete the project");
    }
  }
  async function doSend(a: Agreement) {
    setError(null);
    try {
      await setAgreementStatus(a.id, "Waiting for client");
      setRows((prev) =>
        prev.map((r) => (r.id === a.id ? { ...r, status: "Waiting for client" } : r)),
      );
      flash(`Sent ${a.id} to ${a.clientName}.`);
    } catch (e) {
      // The server refuses an empty agreement; its message says what to add.
      setError(e instanceof Error ? e.message : "Could not send the project");
    }
  }
  function send(a: Agreement) {
    ask({
      title: `Send "${a.title}" to ${a.clientName}?`,
      description: "Your client gets an email and can start reviewing the agreement.",
      confirmLabel: "Send",
      onConfirm: () => void doSend(a),
    });
  }
  function remove(a: Agreement) {
    ask({
      title: `Delete "${a.title}"?`,
      description:
        "The project, its agreement items, team and chat are deleted. This cannot be undone.",
      confirmLabel: "Delete",
      destructive: true,
      onConfirm: () => void doDelete(a),
    });
  }

  if (!ready)
    return (
      <SiteShell workspace>
        <p className="p-10 text-center text-muted-foreground">Loading…</p>
      </SiteShell>
    );
  if (!user) return <AuthRequired />;

  const sortHead = (field: SortField, label: string, extra = "") => (
    <th scope="col" className={`whitespace-nowrap px-4 py-3.5 ${extra}`}>
      <button
        type="button"
        onClick={() => handleSort(field)}
        className="inline-flex min-h-6 items-center gap-1.5 font-bold text-slate-900 hover:text-black dark:text-foreground"
      >
        <span>{label}</span>
        {sortField === field ? (
          sortOrder === "asc" ? (
            <ArrowUp className="h-3 w-3 text-primary" />
          ) : (
            <ArrowDown className="h-3 w-3 text-primary" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 text-slate-400" />
        )}
      </button>
    </th>
  );

  const filterSelect =
    "h-11 shrink-0 rounded-lg border border-border bg-white px-3 text-sm text-foreground outline-none focus:border-primary dark:bg-card";

  return (
    <DirectoryPage
      title="Your projects"
      subtitle="Every project you created or were added to, as the service provider or as the client."
      actions={
        <ActionLink to="/projects/new" side="provider" primary>
          <Plus className="h-3.5 w-3.5" aria-hidden /> New project
        </ActionLink>
      }
    >
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/20 bg-destructive/10 px-3.5 py-2.5 text-sm font-medium text-destructive"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-sm font-semibold text-foreground"
        >
          {notice}
        </p>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card p-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading projects…
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/60 p-8 text-center">
          <p className="font-display text-xl text-foreground">No projects yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Create your first project to get started.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Link
              to="/projects/new"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" aria-hidden /> New project
            </Link>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new Event("notrap:start-tour"))}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-border bg-card px-5 text-sm font-semibold text-foreground transition hover:border-primary"
            >
              Take a quick tour
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <form
            className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-lg shadow-slate-900/10 dark:border-border dark:bg-card lg:flex-row lg:items-center"
            onSubmit={(e) => {
              e.preventDefault();
              applyFilters();
            }}
          >
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-primary"
                aria-hidden
              />
              <input
                type="search"
                value={draft.query}
                onChange={(e) => setDraft({ ...draft, query: e.target.value })}
                aria-label="Search projects"
                placeholder="Search by project or client…"
                className="h-11 w-full rounded-lg border border-border bg-white pl-11 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary dark:bg-card"
              />
            </div>

            <select
              value={draft.role}
              onChange={(e) => setDraft({ ...draft, role: e.target.value as RoleFilter })}
              aria-label="My role"
              className={filterSelect}
            >
              <option value="all">All projects</option>
              <option value="provider">I am the service provider</option>
              <option value="client">I am the client</option>
            </select>

            <select
              value={draft.status}
              onChange={(e) => setDraft({ ...draft, status: e.target.value })}
              aria-label="Status"
              className={filterSelect}
            >
              <option value="all">All statuses</option>
              <option value="Draft">Draft</option>
              <option value="Waiting for client">Sent to client</option>
              <option value="Accepted">In review</option>
              <option value="Approved">Active / Approved</option>
              <option value="Cancelled">Cancelled</option>
            </select>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={clearAll}
                className="inline-flex h-11 items-center gap-1.5 rounded-lg px-4 text-sm font-semibold text-primary transition hover:bg-primary/10"
              >
                <RotateCcw className="h-4 w-4" aria-hidden />
                Clear All
              </button>
              <button
                type="submit"
                className="inline-flex h-11 items-center rounded-lg bg-primary px-7 text-sm font-semibold text-primary-foreground shadow-xs transition hover:bg-primary/90"
              >
                Apply
              </button>
            </div>
          </form>

          <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-lg shadow-slate-900/10 dark:border-border dark:bg-card">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-primary/10 font-sans text-sm font-bold text-slate-900 dark:border-border dark:bg-muted/30 dark:text-foreground">
                    {sortHead("id", "Agreement ID")}
                    {sortHead("title", "Project Name")}
                    {sortHead("other", "Client / Provider")}
                    <th scope="col" className="whitespace-nowrap px-4 py-3.5 font-bold">
                      Mobile / Contact
                    </th>
                    {sortHead("start", "Start Date")}
                    {sortHead("items", "Items", "text-center")}
                    {sortHead("status", "Status")}
                    {sortHead("activity", "Activity")}
                    <th scope="col" className="whitespace-nowrap px-2 py-3.5 text-center font-bold">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-border">
                  {pagedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={9}
                        className="px-4 py-12 text-center text-sm text-muted-foreground"
                      >
                        No projects match your search.
                      </td>
                    </tr>
                  ) : (
                    pagedRows.map((a) => (
                      <ProjectRow
                        key={a.id}
                        a={a}
                        onCopy={copy}
                        onSend={() => send(a)}
                        onDelete={() => remove(a)}
                      />
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm dark:border-border">
                <span className="text-muted-foreground">
                  Page {currentPage} of {totalPages} · {filtered.length} projects
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={currentPage === 1}
                    onClick={() => setPage(currentPage - 1)}
                    className="h-9 rounded-md border border-border px-3 disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={currentPage === totalPages}
                    onClick={() => setPage(currentPage + 1)}
                    className="h-9 rounded-md border border-border px-3 disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {confirmDialog}
    </DirectoryPage>
  );
}

function ProjectRow({
  a,
  onCopy,
  onSend,
  onDelete,
}: {
  a: Agreement;
  onCopy: (text: string, label: string) => void;
  onSend: () => void;
  onDelete: () => void;
}) {
  const other = otherParty(a);
  const st = statusView(a);
  const act = lastActivity(a);
  const mine = needsMyAction(a);
  const isOwner = a.myRole === "owner";
  const editable =
    isOwner &&
    (a.status === "Draft" ||
      a.status === "Waiting for client" ||
      (a.status === "Accepted" && !a.clientApprovedAt));
  const canCountersign = isOwner && a.status === "Accepted" && !!a.clientApprovedAt;
  const canSend = isOwner && a.status === "Draft";
  const canDelete = isOwner && a.status !== "Approved";
  const icon = "mr-2 h-4 w-4 text-slate-400";

  return (
    <tr className="bg-white transition-colors hover:bg-primary/5 dark:bg-card dark:hover:bg-muted/40">
      <td className="whitespace-nowrap px-4 py-3.5 align-middle">
        <Link
          to="/projects/$id"
          params={{ id: a.id }}
          className="font-mono font-bold text-primary hover:underline"
        >
          {a.id}
        </Link>
      </td>
      <td className="px-4 py-3.5 align-middle">
        <p className="font-semibold text-slate-900 dark:text-foreground">{a.title}</p>
        {mine ? (
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">Action needed</p>
        ) : null}
        {a.myRole ? (
          // The designation is user-entered text: React escapes it, it is only ever rendered as text.
          <p className="text-xs text-muted-foreground">
            You are: {roleBadgeLabel(a.myRole, a.myDesignation)}
          </p>
        ) : null}
      </td>
      <td className="px-4 py-3.5 align-middle">
        <div className="flex items-center gap-2.5">
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 font-mono text-xs font-bold text-primary"
            aria-hidden
          >
            {(other.name || other.email).charAt(0).toUpperCase()}
          </span>
          <span className="min-w-0">
            <span className="block font-medium text-slate-900 dark:text-foreground">
              {other.name}
            </span>
            <span className="block text-xs text-muted-foreground">{other.label}</span>
          </span>
        </div>
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 align-middle font-mono text-slate-900 dark:text-foreground">
        {other.phone ? (
          <a href={`tel:${other.phone}`} className="hover:underline">
            {other.phone}
          </a>
        ) : (
          <span className="text-slate-400">—</span>
        )}
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 align-middle text-slate-700 dark:text-muted-foreground">
        {fmtDate(a.createdAt)}
      </td>
      <td className="whitespace-nowrap px-4 py-3.5 text-center align-middle font-mono font-medium text-slate-900 dark:text-foreground">
        {a.itemCount} {a.itemCount === 1 ? "item" : "items"}
      </td>
      <td className={`whitespace-nowrap px-4 py-3.5 align-middle ${st.cls}`}>{st.text}</td>
      <td className="whitespace-nowrap px-4 py-3.5 align-middle">
        <p className="text-slate-900 dark:text-foreground">{fmtShort(act.at)}</p>
        <p className="text-xs text-muted-foreground">{act.label}</p>
      </td>
      <td className="whitespace-nowrap px-2 py-3.5 text-center align-middle">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={`Actions for ${a.title}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-primary/10 hover:text-primary"
            >
              <MoreVertical className="h-4 w-4" aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56 text-sm">
            <DropdownMenuItem asChild>
              <Link to="/projects/$id" params={{ id: a.id }}>
                <Eye className={icon} aria-hidden />
                <span>View Agreement Details</span>
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to="/projects/$id/chat" params={{ id: a.id }}>
                <MessageSquare className={icon} aria-hidden />
                <span>Project Chat</span>
              </Link>
            </DropdownMenuItem>
            {editable && (
              <DropdownMenuItem asChild>
                <Link to="/agreements/$id/edit" params={{ id: a.id }}>
                  <Pencil className={icon} aria-hidden />
                  <span>Edit Agreement</span>
                </Link>
              </DropdownMenuItem>
            )}
            {canSend && (
              <DropdownMenuItem
                onClick={onSend}
                className="font-semibold text-primary focus:text-primary"
              >
                <Send className="mr-2 h-4 w-4" aria-hidden />
                <span>Send to client</span>
              </DropdownMenuItem>
            )}
            {canCountersign && (
              <DropdownMenuItem asChild>
                <Link to="/projects/$id/agreement" params={{ id: a.id }} className="text-primary">
                  <CheckCircle2 className="mr-2 h-4 w-4" aria-hidden />
                  <span>Countersign Agreement</span>
                </Link>
              </DropdownMenuItem>
            )}
            {other.phone && (
              <DropdownMenuItem asChild>
                <a href={`tel:${other.phone}`}>
                  <Phone className={icon} aria-hidden />
                  <span>Call ({other.phone})</span>
                </a>
              </DropdownMenuItem>
            )}
            {canDelete && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={onDelete} className="text-rose-600 focus:text-rose-600">
                  <Trash2 className="mr-2 h-4 w-4" aria-hidden />
                  <span>Delete Agreement</span>
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </td>
    </tr>
  );
}
