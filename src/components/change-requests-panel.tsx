import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  ChevronRight,
  CircleSlash,
  FileText,
  Loader2,
  Plus,
  ShieldCheck,
  UserCheck,
  XCircle,
} from "lucide-react";
import {
  acceptChangeRequest,
  approveChangeRequest,
  assignChangeRequest,
  createChangeRequest,
  fetchChangeRequest,
  listChangeRequests,
  listProjectMembers,
  rejectChangeRequest,
  setChangeRequestStatus,
  type AgStatus,
  type ChangeRequest,
  type CrPriority,
  type ProjectMember,
  type ProjectRole,
} from "@/lib/agreements";
import { CR_STATUS_STYLE, formatMoney, parseMoneyToCents } from "@/lib/money";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const btnPrimary =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50";
const btnGhost =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 text-sm font-semibold text-foreground transition hover:border-primary hover:text-primary disabled:opacity-50";
const btnDanger =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-destructive/30 bg-background px-3 text-sm font-semibold text-destructive transition hover:bg-destructive/10 disabled:opacity-50";
const field =
  "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary";

const PRIORITY_STYLE: Record<CrPriority, string> = {
  low: "bg-muted text-muted-foreground",
  normal: "bg-primary/10 text-primary",
  high: "bg-warning/20 text-foreground",
  urgent: "bg-destructive/10 text-destructive",
};

const fmtDate = (ms?: number) =>
  ms
    ? new Date(ms).toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";

export function ChangeRequestsPanel({
  agreementId,
  meId,
  myRole,
  canViewFinancials,
  agreementStatus,
  currency,
  onLoaded,
}: {
  agreementId: string;
  meId: string;
  myRole: ProjectRole;
  canViewFinancials: boolean;
  agreementStatus: AgStatus;
  currency: string;
  /** Called with the full list every time it is (re)loaded, so a heading outside the panel can count them. */
  onLoaded?: (requests: ChangeRequest[]) => void;
}) {
  const [requests, setRequests] = useState<ChangeRequest[]>([]);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Awaited<ReturnType<typeof fetchChangeRequest>> | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [decisionNote, setDecisionNote] = useState("");
  const [assignTo, setAssignTo] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<CrPriority>("normal");
  const [priceDelta, setPriceDelta] = useState("");
  const [etaDays, setEtaDays] = useState("");
  const [newAssignee, setNewAssignee] = useState("");

  const canRaise = (myRole === "owner" || myRole === "client") && agreementStatus === "Approved";
  const developers = useMemo(
    () => members.filter((m) => m.role === "developer" || m.role === "viewer"),
    [members],
  );
  const raisedByClient = useMemo(() => {
    const cr = detail?.changeRequest;
    if (!cr) return false;
    return members.some((m) => m.userId === cr.raisedBy && m.role === "client");
  }, [detail?.changeRequest, members]);

  const load = useCallback(async () => {
    try {
      const rows = await listChangeRequests(agreementId);
      setRequests(rows);
      onLoaded?.(rows);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load change requests");
    } finally {
      setLoading(false);
    }
  }, [agreementId, onLoaded]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    void listProjectMembers(agreementId)
      .then((rows) => {
        if (!cancelled) setMembers(rows.filter((m) => m.status === "active"));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [agreementId]);

  const openDetail = useCallback(async (crId: string) => {
    setSelectedId(crId);
    setDetailLoading(true);
    setDecisionNote("");
    try {
      const d = await fetchChangeRequest(crId);
      setDetail(d);
      setAssignTo(d.changeRequest.assignedTo ?? "");
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load that change request");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  async function afterAction(crId: string) {
    await load();
    await openDetail(crId);
  }

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy("create");
    setError(null);
    try {
      const input: Parameters<typeof createChangeRequest>[1] = {
        title: title.trim(),
        description: description.trim(),
        priority,
        priceDeltaCents: parseMoneyToCents(priceDelta) ?? 0,
      };
      if (etaDays.trim() !== "") input.etaDays = Number(etaDays);
      if (newAssignee) input.assignedTo = newAssignee;
      await createChangeRequest(agreementId, input);
      setCreateOpen(false);
      setTitle("");
      setDescription("");
      setPriority("normal");
      setPriceDelta("");
      setEtaDays("");
      setNewAssignee("");
      await load();
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : "Could not create the change request");
    } finally {
      setBusy(null);
    }
  }

  async function approve(crId: string) {
    setBusy("approve");
    try {
      await approveChangeRequest(crId, decisionNote.trim() || undefined);
      await afterAction(crId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not approve");
    } finally {
      setBusy(null);
    }
  }

  async function reject(crId: string) {
    if (!decisionNote.trim()) {
      setError("Add a note explaining why this change request is rejected.");
      return;
    }
    setBusy("reject");
    try {
      await rejectChangeRequest(crId, decisionNote.trim());
      await afterAction(crId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reject");
    } finally {
      setBusy(null);
    }
  }

  async function accept(crId: string) {
    setBusy("accept");
    try {
      await acceptChangeRequest(crId);
      await afterAction(crId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not accept");
    } finally {
      setBusy(null);
    }
  }

  async function assign(crId: string) {
    setBusy("assign");
    try {
      await assignChangeRequest(crId, assignTo || null);
      await afterAction(crId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not assign");
    } finally {
      setBusy(null);
    }
  }

  async function move(crId: string, status: "In progress" | "Completed" | "Cancelled") {
    setBusy(status);
    try {
      await setChangeRequestStatus(crId, status);
      await afterAction(crId);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update the status");
    } finally {
      setBusy(null);
    }
  }

  const cr = detail?.changeRequest;
  const canApprove =
    myRole === "owner" &&
    cr?.status === "Submitted" &&
    (cr.priceDeltaCents === 0 || raisedByClient || !!cr.clientAcceptedAt);
  const needsClientAcceptance =
    myRole === "client" &&
    cr?.status === "Submitted" &&
    !raisedByClient &&
    (cr.priceDeltaCents ?? 0) !== 0 &&
    !cr.clientAcceptedAt;
  const canMove = !!cr && (myRole === "owner" || (!!cr.assignedTo && cr.assignedTo === meId));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Change requests are post-approval scope changes. The provider must approve one before work
          starts.
        </p>
        {canRaise && (
          <button type="button" onClick={() => setCreateOpen(true)} className={btnPrimary}>
            <Plus className="h-4 w-4" aria-hidden /> New change request
          </button>
        )}
      </div>

      {loading ? (
        <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading change requests…
        </p>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-10 text-center">
          <FileText className="mx-auto h-6 w-6 text-muted-foreground" aria-hidden />
          <p className="mt-2 text-sm font-semibold text-foreground">No change requests yet</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {canRaise
              ? "Raise one when the client asks for something outside the approved scope."
              : "The client or provider can raise one after the agreement is approved."}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border bg-primary/10 font-bold text-slate-900 dark:text-foreground">
                <th scope="col" className="px-4 py-3">
                  ID
                </th>
                <th scope="col" className="px-4 py-3">
                  Change
                </th>
                <th scope="col" className="px-4 py-3">
                  Status
                </th>
                <th scope="col" className="px-4 py-3">
                  Raised by
                </th>
                {canViewFinancials && (
                  <th scope="col" className="px-4 py-3">
                    Value
                  </th>
                )}
                <th scope="col" className="px-4 py-3 text-right">
                  Open
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {requests.map((r) => (
                <tr key={r.id} className="hover:bg-primary/5">
                  <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-foreground">
                    {r.displayId}
                  </td>
                  <td className="max-w-[18rem] px-4 py-3.5">
                    <span className="block truncate font-semibold text-foreground">{r.title}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                      <span
                        className={`rounded-full px-1.5 py-0.5 font-bold ${PRIORITY_STYLE[r.priority]}`}
                      >
                        {r.priority}
                      </span>
                      {r.assignedToName && (
                        <span className="truncate text-muted-foreground">
                          Assigned: {r.assignedToName}
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${CR_STATUS_STYLE[r.status]}`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 text-xs text-muted-foreground">
                    {r.raisedByName ?? "—"}
                  </td>
                  {canViewFinancials && (
                    <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-foreground">
                      {r.priceDeltaCents
                        ? formatMoney(r.priceDeltaCents, r.currency ?? currency)
                        : "—"}
                    </td>
                  )}
                  <td className="whitespace-nowrap px-4 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => void openDetail(r.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1 text-xs font-bold text-foreground transition hover:border-primary hover:text-primary"
                    >
                      Details <ChevronRight className="h-3.5 w-3.5" aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/20 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      )}

      {/* Create dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>New change request</DialogTitle>
            <DialogDescription>
              Describe what changed. The provider approves it before work starts. A price change can
              be added here.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void create(e)} className="space-y-3">
            <label className="block text-xs font-medium text-muted-foreground">
              Title
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                maxLength={200}
                placeholder="Add a customer login screen"
                className={field}
              />
            </label>
            <label className="block text-xs font-medium text-muted-foreground">
              Description
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                required
                rows={4}
                maxLength={5000}
                placeholder="What should be added or changed, and why?"
                className={`${field} resize-none`}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-muted-foreground">
                Priority
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as CrPriority)}
                  className={field}
                >
                  <option value="low">Low</option>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Extra price (optional)
                <input
                  value={priceDelta}
                  onChange={(e) => setPriceDelta(e.target.value)}
                  inputMode="decimal"
                  placeholder="250.00 (negative for a credit)"
                  className={field}
                />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Extra days (optional)
                <input
                  value={etaDays}
                  onChange={(e) => setEtaDays(e.target.value)}
                  inputMode="numeric"
                  placeholder="3"
                  className={field}
                />
              </label>
              <label className="block text-xs font-medium text-muted-foreground">
                Assign to (optional)
                <select
                  value={newAssignee}
                  onChange={(e) => setNewAssignee(e.target.value)}
                  className={field}
                >
                  <option value="">Unassigned</option>
                  {developers.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {[m.firstName, m.lastName].filter(Boolean).join(" ") || m.email}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <DialogFooter className="gap-2 sm:gap-2">
              <button type="button" className={btnGhost} onClick={() => setCreateOpen(false)}>
                Cancel
              </button>
              <button type="submit" className={btnPrimary} disabled={busy === "create"}>
                {busy === "create" && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                Submit change request
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Detail dialog */}
      <Dialog open={!!selectedId} onOpenChange={(open) => !open && setSelectedId(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {detailLoading || !cr ? (
            <p className="flex items-center gap-2 py-10 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading…
            </p>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm text-muted-foreground">{cr.displayId}</span>
                  <span>{cr.title}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${CR_STATUS_STYLE[cr.status]}`}
                  >
                    {cr.status}
                  </span>
                </DialogTitle>
                <DialogDescription>{cr.description}</DialogDescription>
              </DialogHeader>

              <div className="grid gap-3 sm:grid-cols-2">
                <Info label="Raised by" value={cr.raisedByName ?? "—"} />
                <Info label="Assigned to" value={cr.assignedToName ?? "Unassigned"} />
                <Info label="Priority" value={cr.priority} />
                <Info label="Created" value={fmtDate(cr.createdAt)} />
                {canViewFinancials && (
                  <Info
                    label="Price change"
                    value={
                      cr.priceDeltaCents
                        ? formatMoney(cr.priceDeltaCents, cr.currency ?? currency)
                        : "No price change"
                    }
                  />
                )}
                <Info
                  label="Extra time"
                  value={cr.etaDays ? `${cr.etaDays} day${cr.etaDays === 1 ? "" : "s"}` : "—"}
                />
                {cr.decisionNote && <Info label="Decision note" value={cr.decisionNote} />}
                {cr.clientAcceptedAt && (
                  <Info label="Client accepted" value={fmtDate(cr.clientAcceptedAt)} />
                )}
              </div>

              {detail.attachments.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Attachments</p>
                  <ul className="mt-1 space-y-1">
                    {detail.attachments.map((att) => (
                      <li key={att.id} className="text-sm text-foreground">
                        {att.filename}{" "}
                        <span className="text-xs text-muted-foreground">
                          ({Math.round(att.sizeBytes / 1024)} KB)
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <div>
                <p className="text-xs font-medium text-muted-foreground">Activity</p>
                <ol className="mt-1 space-y-1 border-l border-border pl-3">
                  {detail.events.map((ev) => (
                    <li key={ev.id} className="text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">{eventLabel(ev.type)}</span>
                      {ev.actorName ? ` · ${ev.actorName}` : ""} · {fmtDate(ev.createdAt)}
                    </li>
                  ))}
                </ol>
              </div>

              {myRole === "owner" && cr.status === "Submitted" && (
                <div className="rounded-lg border border-border bg-muted/20 p-3">
                  <label className="block text-xs font-medium text-muted-foreground">
                    Decision note (required to reject)
                    <textarea
                      value={decisionNote}
                      onChange={(e) => setDecisionNote(e.target.value)}
                      rows={2}
                      className={`${field} resize-none`}
                    />
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void approve(cr.id)}
                      disabled={!!busy || !canApprove}
                      className={btnPrimary}
                      title={
                        !canApprove ? "The client must accept this priced change first" : undefined
                      }
                    >
                      {busy === "approve" ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : (
                        <ShieldCheck className="h-4 w-4" aria-hidden />
                      )}
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => void reject(cr.id)}
                      disabled={!!busy}
                      className={btnDanger}
                    >
                      {busy === "reject" ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : (
                        <XCircle className="h-4 w-4" aria-hidden />
                      )}
                      Reject
                    </button>
                  </div>
                  {!canApprove && (
                    <p className="mt-2 text-[11px] text-warning">
                      This change adds a price and was not raised by the client, so the client must
                      accept it first.
                    </p>
                  )}
                </div>
              )}

              {needsClientAcceptance && (
                <button
                  type="button"
                  onClick={() => void accept(cr.id)}
                  disabled={!!busy}
                  className={btnPrimary}
                >
                  {busy === "accept" ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : (
                    <UserCheck className="h-4 w-4" aria-hidden />
                  )}
                  Accept the price change
                </button>
              )}

              {myRole === "owner" && (
                <div className="flex flex-wrap items-end gap-2 rounded-lg border border-border p-3">
                  <label className="min-w-[12rem] flex-1 text-xs font-medium text-muted-foreground">
                    Assign to
                    <select
                      value={assignTo}
                      onChange={(e) => setAssignTo(e.target.value)}
                      className={field}
                    >
                      <option value="">Unassigned</option>
                      {developers.map((m) => (
                        <option key={m.userId} value={m.userId}>
                          {[m.firstName, m.lastName].filter(Boolean).join(" ") || m.email}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    onClick={() => void assign(cr.id)}
                    disabled={!!busy}
                    className={btnGhost}
                  >
                    {busy === "assign" ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    ) : null}
                    Save assignment
                  </button>
                </div>
              )}

              {canMove && (cr.status === "Approved" || cr.status === "In progress") && (
                <div className="flex flex-wrap gap-2">
                  {cr.status === "Approved" && (
                    <button
                      type="button"
                      onClick={() => void move(cr.id, "In progress")}
                      disabled={!!busy}
                      className={btnPrimary}
                    >
                      {busy === "In progress" ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" aria-hidden />
                      )}
                      Start work
                    </button>
                  )}
                  {cr.status === "In progress" && (
                    <button
                      type="button"
                      onClick={() => void move(cr.id, "Completed")}
                      disabled={!!busy}
                      className={btnPrimary}
                    >
                      {busy === "Completed" ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" aria-hidden />
                      )}
                      Mark complete
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void move(cr.id, "Cancelled")}
                    disabled={!!busy}
                    className={btnDanger}
                  >
                    {busy === "Cancelled" ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                    ) : (
                      <CircleSlash className="h-4 w-4" aria-hidden />
                    )}
                    Cancel CR
                  </button>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-background p-2.5">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className="mt-0.5 break-words text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}

function eventLabel(type: string): string {
  const labels: Record<string, string> = {
    cr_submitted: "Submitted",
    cr_updated: "Updated",
    cr_approved: "Approved by provider",
    cr_rejected: "Rejected by provider",
    cr_client_accepted: "Client accepted the price change",
    cr_assigned: "Assignment changed",
    cr_status_changed: "Status changed",
  };
  return labels[type] ?? type;
}
