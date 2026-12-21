import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  Bell,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Send,
  ShieldCheck,
  Trash2,
  UserRound,
  XCircle,
} from "lucide-react";
import { useConfirmDialog } from "@/components/confirm-dialog";
import { PhaseBadge, phaseOf } from "@/components/workspace";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  approveAgreement,
  countersign,
  deleteAgreement,
  remindParty,
  requestChanges,
  resubmit,
  setAgreementStatus,
  useAgreement,
  useSessionUser,
  type Party,
} from "@/lib/agreements";
import { formatMoney } from "@/lib/money";
import {
  clearSentFingerprint,
  flaggedFingerprint,
  readSentFingerprint,
  writeSentFingerprint,
} from "@/lib/review-sent";

const fmtDateTime = (ms?: number) =>
  ms
    ? new Date(ms).toLocaleString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";

const btnPrimary =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-md bg-app-accent px-5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50";
const btnGhost =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-app-line bg-app-surface px-4 text-sm font-semibold text-app-ink transition hover:border-app-accent hover:text-app-accent-ink disabled:opacity-50";
const btnDanger =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-md border border-destructive/30 bg-app-surface px-4 text-sm font-semibold text-destructive transition hover:bg-destructive/10 disabled:opacity-50";

type Msg = { kind: "ok" | "error"; text: string };

/**
 * The agreement itself: its information, commercial summary and lifecycle actions for the signed-in person's role on
 * this project. Change Requests are their own tab. Rendered inside the project shell, which owns the page heading, the
 * header and the other tabs; `onChanged` lets the shell reload its own copy of the project after a status change.
 */
export function AgreementView({
  id,
  onChanged,
}: {
  id: string;
  onChanged?: () => void | Promise<void>;
}) {
  const navigate = useNavigate();
  const { user, ready: sessionReady } = useSessionUser();
  const {
    agreement: a,
    myRole,
    canViewFinancials,
    ready,
    error: loadError,
    refresh,
  } = useAgreement(id);
  const { ask, dialog: confirmDialog } = useConfirmDialog();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  // What this device already sent to the provider (see lib/review-sent.ts); read after mount, never during SSR.
  const [sentFingerprint, setSentFingerprint] = useState<string | null>(null);
  const userId = user?.id;
  useEffect(() => {
    setSentFingerprint(userId ? readSentFingerprint(userId, id) : null);
  }, [id, userId]);
  // Once nothing is flagged any more (the provider resubmitted), what was sent no longer applies.
  const flaggedNow = a ? flaggedFingerprint(a.items) : null;
  useEffect(() => {
    if (flaggedNow !== "") return;
    if (userId) clearSentFingerprint(userId, id);
    setSentFingerprint(null);
  }, [flaggedNow, id, userId]);

  if (!sessionReady || !ready) {
    return <p className="p-10 text-center text-muted-foreground">Loading…</p>;
  }
  if (!user) {
    return (
      <p className="p-10 text-center text-muted-foreground">Sign in to view this agreement.</p>
    );
  }
  if (!a) {
    return (
      <section className="mx-auto max-w-md px-4 py-10 text-center">
        <h2 className="font-display text-2xl font-bold text-foreground">Agreement not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {loadError ?? "This agreement isn't on your account."}
        </p>
        <Link to="/projects" className={`${btnPrimary} mt-6`}>
          Back to projects
        </Link>
      </section>
    );
  }

  // What you can do follows your role on this project (owner = the provider side, client = the client side);
  // developers and viewers can read everything they may see but run no lifecycle action.
  const isOwner = myRole === "owner";
  const isClient = myRole === "client";
  const mySide: Party | null = isOwner ? "provider" : isClient ? "client" : null;
  const phase = phaseOf(a);
  const yourTurn = mySide !== null && phase.waitingOn === mySide;
  const reviewing = isClient && a.status === "Accepted" && !a.clientApprovedAt;
  const other = isClient
    ? { name: a.providerName, email: a.providerEmail, phone: a.providerPhone }
    : { name: a.clientName, email: a.clientEmail, phone: a.clientPhone };
  const flagged = flaggedNow ?? "";
  const changesSent = flagged !== "" && sentFingerprint === flagged;

  /** Reload this view's copy of the agreement, then let the shell reload its own (status badge, header). */
  const reload = async () => {
    await refresh();
    await onChanged?.();
  };

  async function run(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      await reload();
      setMsg({ kind: "ok", text: ok });
    } catch (e) {
      setMsg({ kind: "error", text: e instanceof Error ? e.message : "Something went wrong" });
    } finally {
      setBusy(null);
    }
  }
  const confirmRun = (
    q: string,
    confirmLabel: string,
    key: string,
    fn: () => Promise<unknown>,
    ok: string,
    destructive = false,
  ) => ask({ title: q, confirmLabel, destructive, onConfirm: () => void run(key, fn, ok) });
  const spin = (key: string) =>
    busy === key && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />;

  // The owner's Send control, shown in the draft banner.
  const sendButton = (
    <button
      key="send"
      className={btnPrimary}
      // Not disabled on an empty draft: the server says what is missing, and that message is shown.
      disabled={!!busy}
      onClick={() =>
        confirmRun(
          `Send "${a.title}" to ${a.clientName}?`,
          "Send",
          "send",
          () => setAgreementStatus(a.id, "Waiting for client"),
          "Sent to your client.",
        )
      }
    >
      {spin("send") || <Send className="h-4 w-4" aria-hidden />} Send to client
    </button>
  );

  // What this person can do right now.
  const actions: React.ReactNode[] = [];
  if (isOwner) {
    // A draft's Send control lives in the draft banner below (one control, not two).
    if (a.status === "Accepted" && !a.clientApprovedAt && a.changesCount > 0)
      actions.push(
        <button
          key="resubmit"
          className={btnPrimary}
          disabled={!!busy}
          onClick={() =>
            void run("resubmit", () => resubmit(a.id), "Sent back for another review.")
          }
        >
          {spin("resubmit") || <Send className="h-4 w-4" aria-hidden />} Resubmit for review
        </button>,
      );
    if (a.status === "Accepted" && a.clientApprovedAt)
      actions.push(
        <button
          key="sign"
          className={btnPrimary}
          disabled={!!busy}
          onClick={() =>
            confirmRun(
              "Countersign and finalize this agreement?",
              "Countersign",
              "sign",
              () => countersign(a.id),
              "Countersigned. The agreement is final.",
            )
          }
        >
          {spin("sign") || <ShieldCheck className="h-4 w-4" aria-hidden />} Countersign
        </button>,
      );
    if (a.status === "Waiting for client")
      actions.push(
        <button
          key="cancel"
          className={btnDanger}
          disabled={!!busy}
          onClick={() =>
            confirmRun(
              "Cancel this agreement? Your client will be told.",
              "Cancel agreement",
              "cancel",
              () => setAgreementStatus(a.id, "Cancelled"),
              "Agreement cancelled.",
              true,
            )
          }
        >
          {spin("cancel") || <XCircle className="h-4 w-4" aria-hidden />} Cancel agreement
        </button>,
      );
    if (a.status === "Draft" || a.status === "Cancelled")
      actions.push(
        <button
          key="delete"
          className={btnDanger}
          disabled={!!busy}
          onClick={() =>
            ask({
              title: `Delete ${a.id}?`,
              description: "Its files are removed too and this can't be undone.",
              confirmLabel: "Delete",
              destructive: true,
              onConfirm: () => {
                setBusy("delete");
                deleteAgreement(a.id)
                  .then(() => navigate({ to: "/projects" }))
                  .catch((e) => {
                    setMsg({
                      kind: "error",
                      text: e instanceof Error ? e.message : "Could not delete",
                    });
                    setBusy(null);
                  });
              },
            })
          }
        >
          {spin("delete") || <Trash2 className="h-4 w-4" aria-hidden />} Delete
        </button>,
      );
  } else if (isClient) {
    if (a.status === "Waiting for client")
      actions.push(
        <button
          key="accept"
          className={btnPrimary}
          disabled={!!busy}
          onClick={() =>
            void run(
              "accept",
              () => setAgreementStatus(a.id, "Accepted"),
              "Accepted. You can now review each item.",
            )
          }
        >
          {spin("accept") || <CheckCircle2 className="h-4 w-4" aria-hidden />} Accept
        </button>,
      );
    if (reviewing && a.changesCount > 0 && !changesSent)
      actions.push(
        <button
          key="changes"
          className={btnPrimary}
          disabled={!!busy}
          onClick={() =>
            void run(
              "changes",
              async () => {
                await requestChanges(a.id);
                if (userId) writeSentFingerprint(userId, a.id, flagged);
                setSentFingerprint(flagged);
              },
              "Your notes were sent to the provider.",
            )
          }
        >
          {spin("changes") || <Send className="h-4 w-4" aria-hidden />} Send change requests
        </button>,
      );
    if (reviewing && a.changesCount > 0 && changesSent)
      actions.push(
        <p key="changes-sent" role="status" className="text-sm font-medium text-muted-foreground">
          Change requests sent to the provider. They will update the flagged items and send them
          back to you.
        </p>,
      );
    if (reviewing && a.changesCount === 0)
      actions.push(
        <button
          key="approve"
          className={btnPrimary}
          disabled={!!busy}
          onClick={() =>
            confirmRun(
              "Approve every item and sign off?",
              "Approve and sign off",
              "approve",
              () => approveAgreement(a.id, true),
              "Approved. Waiting for the provider's countersignature.",
            )
          }
        >
          {spin("approve") || <ShieldCheck className="h-4 w-4" aria-hidden />} Approve &amp; sign
          off
        </button>,
      );
  }
  if (
    mySide !== null &&
    phase.waitingOn !== null &&
    phase.waitingOn !== mySide &&
    !(reviewing && a.changesCount > 0)
  )
    actions.push(
      <button
        key="remind"
        className={btnGhost}
        disabled={!!busy}
        onClick={() =>
          void run("remind", () => remindParty(a.id), `Reminder emailed to ${other.name}.`)
        }
      >
        {spin("remind") || <Bell className="h-4 w-4" aria-hidden />} Send reminder
      </button>,
    );

  return (
    <>
      <section className="w-full">
        {/* The project is still a draft: only its owner and team can see it, and the client cannot yet. */}
        {a.status === "Draft" && !isClient && (
          <div
            role="note"
            className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-warning/50 bg-warning/20 px-4 py-3 text-sm font-medium text-app-ink"
          >
            <p className="min-w-0">
              {isOwner
                ? "Draft — this project is not visible to the client yet. Add the agreement items, then Send to client."
                : "Draft — not yet sent to the client."}
            </p>
            {isOwner && sendButton}
          </div>
        )}

        {/* Header */}
        <div className="rounded-lg border border-app-line bg-app-surface p-4 sm:p-6">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 items-start gap-4">
              <div className="min-w-0">
                <h2 className="app-h2 break-words font-display">{a.title}</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  <span className="font-mono font-semibold text-foreground">{a.id}</span> · Created{" "}
                  {fmtDateTime(a.createdAt)}
                  {canViewFinancials && a.effectiveValueCents !== undefined && (
                    <> · {formatMoney(a.effectiveValueCents, a.currency)}</>
                  )}
                  {a.memberCount !== undefined && (
                    <>
                      {" "}
                      · {a.memberCount} member{a.memberCount === 1 ? "" : "s"}
                    </>
                  )}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <PhaseBadge a={a} />
                  {yourTurn && (
                    <span className="rounded-full bg-warning px-2.5 py-0.5 text-xs font-bold text-foreground">
                      Your turn
                    </span>
                  )}
                </div>
              </div>
            </div>
            {actions.length > 0 && (
              <div className="flex flex-wrap gap-2 lg:justify-end">{actions}</div>
            )}
          </div>
        </div>

        {msg && (
          <p
            role={msg.kind === "error" ? "alert" : "status"}
            className={`mt-4 rounded-xl border px-4 py-3 text-sm font-medium ${
              msg.kind === "ok"
                ? "border-success/30 bg-success/10 text-foreground"
                : "border-destructive/20 bg-destructive/10 text-destructive"
            }`}
          >
            {msg.text}
          </p>
        )}

        {/* Accordion sections */}
        <Accordion type="multiple" defaultValue={["info"]} className="mt-5 space-y-4">
          <Panel
            value="info"
            icon={<UserRound className="h-5 w-5" aria-hidden />}
            title="Agreement Information"
          >
            <dl className="grid gap-x-8 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
              <Info label="Agreement ID">
                <span className="font-mono">{a.id}</span>
              </Info>
              <Info label="Status">{phase.label}</Info>
              <Info label="Created">{fmtDateTime(a.createdAt)}</Info>
              <Info label="Items">{a.itemCount}</Info>
              <Info label="Service provider">
                <Person
                  name={a.providerName}
                  email={a.providerEmail}
                  phone={a.providerPhone}
                  you={isOwner}
                />
              </Info>
              <Info label="Client">
                <Person
                  name={a.clientName}
                  email={a.clientEmail}
                  phone={a.clientPhone}
                  you={isClient}
                />
              </Info>
              <Info label="Client approved">{fmtDateTime(a.clientApprovedAt)}</Info>
              <Info label="Provider signed">{fmtDateTime(a.providerApprovedAt)}</Info>
            </dl>
          </Panel>
        </Accordion>
      </section>

      {confirmDialog}
    </>
  );
}

function Panel({
  value,
  icon,
  title,
  children,
}: {
  value: string;
  icon: React.ReactNode;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <AccordionItem
      value={value}
      className="overflow-hidden rounded-lg border border-app-line bg-app-surface"
    >
      <AccordionTrigger className="px-4 py-4 text-left text-base font-semibold text-app-ink hover:no-underline sm:px-6">
        <span className="flex items-center gap-3">
          <span className="text-app-accent">{icon}</span>
          {title}
        </span>
      </AccordionTrigger>
      <AccordionContent className="border-t border-app-line px-4 pb-6 pt-5 sm:px-6">
        {children}
      </AccordionContent>
    </AccordionItem>
  );
}

function Info({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 break-words text-sm font-semibold text-foreground">{children}</dd>
    </div>
  );
}

function Person({
  name,
  email,
  phone,
  you,
}: {
  name: string;
  email: string;
  phone?: string | undefined;
  you: boolean;
}) {
  return (
    <span className="block">
      {name}
      {you && (
        <span className="ml-1.5 rounded bg-primary/10 px-1.5 py-0.5 text-[11px] font-bold text-primary">
          You
        </span>
      )}
      <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{email}</span>
      {phone && <span className="block text-xs font-normal text-muted-foreground">{phone}</span>}
    </span>
  );
}
