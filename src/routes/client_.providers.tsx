import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Copy,
  Loader2,
  Mail,
  MoreVertical,
  Phone,
  RotateCcw,
  Search,
} from "lucide-react";
import { AuthRequired, SiteShell } from "@/components/site";
import { ActionLink, DirectoryPage } from "@/components/workspace";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { listMyProviders, useSessionUser, type ProviderLink } from "@/lib/agreements";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/client_/providers")({
  head: () =>
    pageHead({
      title: "My providers — NoTrap",
      description: "Service providers who have added you as a client.",
      path: "/client/providers",
      noindex: true,
    }),
  component: MyProviders,
});

type SortField = "name" | "email" | "business" | "added";

const PAGE_SIZE = 10;
const fullName = (p: ProviderLink) => `${p.first_name} ${p.last_name}`.trim() || p.email;
const addedMs = (p: ProviderLink) => (p.linked_at ? new Date(p.linked_at).getTime() : 0);
const fmtDate = (ms: number) =>
  ms
    ? new Date(ms).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric" })
    : "—";

function MyProviders() {
  const { user, ready } = useSessionUser();
  const [rows, setRows] = useState<ProviderLink[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Applied search, and the draft the box edits (copied over by "Apply" / Enter).
  const [query, setQuery] = useState("");
  const [dQuery, setDQuery] = useState("");
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!user?.isClient) return;
    listMyProviders()
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load providers"));
  }, [user]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows ?? [])
      .filter(
        (p) =>
          !q ||
          [fullName(p), p.email, p.business_name ?? "", p.phone ?? ""].some((f) =>
            f.toLowerCase().includes(q),
          ),
      )
      .sort((a, b) => {
        let diff = 0;
        if (sortField === "name") diff = fullName(a).localeCompare(fullName(b));
        else if (sortField === "email") diff = a.email.localeCompare(b.email);
        else if (sortField === "business")
          diff = (a.business_name ?? "").localeCompare(b.business_name ?? "");
        else diff = addedMs(a) - addedMs(b);
        return sortOrder === "asc" ? diff : -diff;
      });
  }, [rows, query, sortField, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const pageNumbers = useMemo(() => {
    const range: number[] = [];
    for (let i = Math.max(2, currentPage - 2); i <= Math.min(totalPages - 1, currentPage + 2); i++)
      range.push(i);
    const out: (number | "ellipsis")[] = [1];
    if (range[0] && range[0] > 2) out.push("ellipsis");
    out.push(...range);
    if (range.length && range[range.length - 1]! < totalPages - 1) out.push("ellipsis");
    if (totalPages > 1) out.push(totalPages);
    return out;
  }, [currentPage, totalPages]);

  function applySearch() {
    setQuery(dQuery);
    setPage(1);
  }

  function clearAll() {
    setDQuery("");
    setQuery("");
    setPage(1);
  }

  function handleSort(field: SortField) {
    if (sortField === field) setSortOrder((o) => (o === "asc" ? "desc" : "asc"));
    else {
      setSortField(field);
      setSortOrder(field === "added" ? "desc" : "asc");
    }
  }

  function copyToClipboard(text: string, label: string) {
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text);
      setNotice(`Copied ${label}!`);
      setTimeout(() => setNotice(null), 2500);
    }
  }

  if (!ready)
    return (
      <SiteShell workspace>
        <p className="p-10 text-center text-muted-foreground">Loading…</p>
      </SiteShell>
    );
  if (!user?.isClient) return <AuthRequired role="client" />;

  const sortHead = (field: SortField, label: string, width: string) => (
    <th scope="col" className={`${width} whitespace-nowrap px-4 py-3.5`}>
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

  return (
    <DirectoryPage
      title="My providers"
      subtitle="Service providers who added you as a client and can share agreements with you."
      actions={
        <ActionLink to="/projects" side="client">
          ← Projects
        </ActionLink>
      }
    >
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-destructive/20 bg-destructive/10 p-3.5 text-sm font-semibold text-destructive"
        >
          {error}
        </div>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-success/30 bg-success/10 px-3.5 py-2.5 text-sm font-semibold text-foreground"
        >
          {notice}
        </p>
      )}

      {rows === null && !error ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card p-10 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading providers…
        </div>
      ) : rows?.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/60 p-8 text-center">
          <p className="font-display text-xl text-foreground">No providers yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Providers who add {user.email} as a client will show up here.
          </p>
        </div>
      ) : rows ? (
        <div className="flex flex-col gap-5">
          {/* Search */}
          <form
            className="flex flex-col gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-lg shadow-slate-900/10 dark:border-border dark:bg-card lg:flex-row lg:items-center"
            onSubmit={(e) => {
              e.preventDefault();
              applySearch();
            }}
          >
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-primary"
                aria-hidden
              />
              <input
                type="search"
                value={dQuery}
                onChange={(e) => setDQuery(e.target.value)}
                aria-label="Search providers"
                placeholder="Search by name, email, business or mobile…"
                className="h-11 w-full rounded-lg border border-border bg-white pl-11 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary dark:bg-card"
              />
            </div>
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

          {/* Table */}
          <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-lg shadow-slate-900/10 dark:border-border dark:bg-card">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/80 bg-primary/10 font-sans text-sm font-bold text-slate-900 dark:border-border dark:bg-muted/30 dark:text-foreground">
                    {sortHead("name", "Provider Name", "w-[22%]")}
                    {sortHead("email", "Email", "w-[24%]")}
                    {sortHead("business", "Business", "w-[18%]")}
                    <th
                      scope="col"
                      className="w-[14%] whitespace-nowrap px-4 py-3.5 font-bold text-slate-900 dark:text-foreground"
                    >
                      Mobile / Contact
                    </th>
                    {sortHead("added", "Added On", "w-[12%]")}
                    <th
                      scope="col"
                      className="w-[10%] whitespace-nowrap px-2 py-3.5 text-center font-bold text-slate-900 dark:text-foreground"
                    >
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-border">
                  {pagedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-4 py-12 text-center text-sm text-muted-foreground"
                      >
                        No providers match your search.
                      </td>
                    </tr>
                  ) : (
                    pagedRows.map((p) => {
                      const name = fullName(p);
                      return (
                        <tr
                          key={p.link_id}
                          className="transition-colors hover:bg-primary/5 dark:hover:bg-muted/40"
                        >
                          <td className="px-4 py-3.5 align-middle">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 font-mono text-xs font-bold text-primary"
                                aria-hidden
                              >
                                {name.charAt(0).toUpperCase()}
                              </span>
                              <span className="min-w-0 font-semibold text-foreground">{name}</span>
                            </div>
                          </td>
                          <td className="break-all px-4 py-3.5 align-middle text-slate-700 dark:text-muted-foreground">
                            {p.email}
                          </td>
                          <td className="px-4 py-3.5 align-middle text-slate-700 dark:text-muted-foreground">
                            {p.business_name || <span className="text-slate-400">—</span>}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 align-middle font-mono text-slate-900 dark:text-foreground">
                            {p.phone ? (
                              <a href={`tel:${p.phone}`} className="hover:underline">
                                {p.phone}
                              </a>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="whitespace-nowrap px-4 py-3.5 align-middle text-slate-700 dark:text-muted-foreground">
                            {fmtDate(addedMs(p))}
                          </td>
                          <td className="whitespace-nowrap px-2 py-3.5 text-center align-middle">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <button
                                  type="button"
                                  aria-label={`Actions for ${name}`}
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-primary/10 hover:text-primary focus-visible:outline-none dark:text-slate-400"
                                >
                                  <MoreVertical className="h-4 w-4" aria-hidden />
                                </button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end" className="w-52 text-sm">
                                <DropdownMenuItem asChild>
                                  <a href={`mailto:${p.email}`}>
                                    <Mail className="mr-2 h-4 w-4 text-slate-400" aria-hidden />
                                    <span>Email Provider</span>
                                  </a>
                                </DropdownMenuItem>
                                {p.phone && (
                                  <DropdownMenuItem asChild>
                                    <a href={`tel:${p.phone}`}>
                                      <Phone className="mr-2 h-4 w-4 text-slate-400" aria-hidden />
                                      <span>Call</span>
                                    </a>
                                  </DropdownMenuItem>
                                )}
                                <DropdownMenuSeparator />
                                <DropdownMenuItem onClick={() => copyToClipboard(p.email, "Email")}>
                                  <Copy className="mr-2 h-4 w-4 text-slate-400" aria-hidden />
                                  <span>Copy Email</span>
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination: only appears once there are more than 10 providers */}
            {totalPages > 1 && (
              <div className="flex items-center justify-end gap-1 border-t border-slate-200/80 bg-primary/10 px-4 py-3 text-xs dark:border-border dark:bg-muted/30">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded px-2 py-1 font-medium text-slate-500 hover:text-slate-900 disabled:opacity-30 dark:text-muted-foreground"
                >
                  Prev
                </button>
                {pageNumbers.map((n, idx) =>
                  n === "ellipsis" ? (
                    <span key={`ell-${idx}`} className="px-1 text-slate-400">
                      …
                    </span>
                  ) : (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPage(n)}
                      aria-current={currentPage === n ? "page" : undefined}
                      className={`h-7 min-w-[28px] rounded px-1.5 text-xs font-semibold transition ${
                        currentPage === n
                          ? "bg-primary text-primary-foreground shadow-2xs"
                          : "text-slate-700 hover:bg-primary/10 dark:text-foreground"
                      }`}
                    >
                      {n}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded px-2 py-1 font-medium text-slate-500 hover:text-slate-900 disabled:opacity-30 dark:text-muted-foreground"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </DirectoryPage>
  );
}
