import { useCallback, useEffect, useState } from "react";
import { api, getStoredUser, type SessionUser } from "./api";

// Agreements live in Postgres (via the NoTrap API); uploaded files live in Cloudflare R2 (item.assetId).
export type Party = "provider" | "client";
export type Section = "Documentation" | "Voice Records" | "Scope of Work";
export type ItemStatus = "Draft" | "Awaiting review" | "Approved" | "Needs changes" | "Saved";
export type AgStatus = "Draft" | "Waiting for client" | "Accepted" | "Approved" | "Cancelled";
export type ProjectRole = "owner" | "client" | "developer" | "viewer";
export type BillingType = "fixed" | "hourly" | "retainer";
export type CrStatus =
  "Submitted" | "Approved" | "Rejected" | "In progress" | "Completed" | "Cancelled";
export type CrPriority = "low" | "normal" | "high" | "urgent";
export type Item = {
  id: string;
  section: Section;
  name: string;
  by: Party;
  status: ItemStatus;
  assetId?: string | undefined;
  note?: string | undefined;
  /** Scope of Work items: the rich-text body, a TipTap document (null/undefined when only a title was written). */
  content?: unknown;
  /** When the item was added (epoch ms); stamped by the server. */
  createdAt?: number | undefined;
};
export type Agreement = {
  id: string;
  title: string;
  status: AgStatus;
  items: Item[];
  createdAt: number;
  providerName: string;
  providerEmail: string;
  clientName: string;
  clientEmail: string;
  providerPhone?: string | undefined;
  clientPhone?: string | undefined;
  itemCount: number;
  approvedCount: number;
  changesCount: number;
  pendingCount: number;
  clientApprovedAt?: number | undefined;
  providerApprovedAt?: number | undefined;
  /** When a reminder was last emailed to whoever the agreement is waiting on. */
  lastRemindedAt?: number | undefined;
  /** The signed-in user's role on this project. */
  myRole?: ProjectRole | undefined;
  /** The signed-in user's label on this project (project_members.designation), e.g. "Incharge manager". */
  myDesignation?: string | null | undefined;
  canViewFinancials?: boolean | undefined;
  memberCount?: number | undefined;
  billingType?: BillingType | undefined;
  amountCents?: number | undefined;
  currency?: string | undefined;
  hourlyRateCents?: number | undefined;
  depositCents?: number | undefined;
  paymentTerms?: string | undefined;
  taxPercent?: number | undefined;
  approvedCrValueCents?: number | undefined;
  effectiveValueCents?: number | undefined;
  crCount?: number | undefined;
  openCrCount?: number | undefined;
};

export type ProjectMember = {
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  role: ProjectRole;
  /** Display label only ("Tester", "Incharge manager"); the permission level is `role`. */
  designation?: string | undefined;
  status: "invited" | "active" | "removed";
  accountStatus?: "active" | "invited" | "suspended" | undefined;
  canViewFinancials: boolean;
  createdAt?: number | undefined;
};

export type ChangeRequest = {
  id: string;
  agreementId: string;
  number: number;
  displayId: string;
  title: string;
  description: string;
  status: CrStatus;
  priority: CrPriority;
  raisedBy: string;
  raisedByName?: string | undefined;
  raisedByEmail?: string | undefined;
  assignedTo?: string | undefined;
  assignedToName?: string | undefined;
  assignedToEmail?: string | undefined;
  priceDeltaCents?: number | undefined;
  currency?: string | undefined;
  etaDays?: number | undefined;
  decisionNote?: string | undefined;
  providerDecisionAt?: number | undefined;
  clientAcceptedAt?: number | undefined;
  createdAt: number;
  updatedAt: number;
};

export type CrEvent = {
  id: string;
  type: string;
  payload: Record<string, unknown>;
  actorEmail?: string | undefined;
  actorName?: string | undefined;
  createdAt: number;
};

export type CrAttachment = {
  id: string;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  kind: string;
  publicUrl?: string | undefined;
  createdAt: number;
};

type SummaryRow = {
  id: string;
  title: string;
  status: string;
  created_at: string;
  provider_email: string;
  provider_first_name: string | null;
  provider_last_name: string | null;
  client_email: string;
  client_first_name: string | null;
  client_last_name: string | null;
  provider_phone: string | null;
  client_phone: string | null;
  item_count: string | number;
  approved_item_count: string | number;
  changes_count: string | number;
  pending_count: string | number;
  client_approved_at: string | null;
  provider_approved_at: string | null;
  my_role?: string;
  my_designation?: string | null;
  can_view_financials?: boolean;
  member_count?: string | number;
  billing_type?: string;
  amount_cents?: string | number | null;
  currency?: string;
  hourly_rate_cents?: string | number | null;
  deposit_cents?: string | number | null;
  payment_terms?: string | null;
  tax_percent?: string | number | null;
  approved_cr_value_cents?: string | number;
  effective_value_cents?: string | number;
  cr_count?: string | number;
  open_cr_count?: string | number;
};
type ItemRow = {
  id: string;
  section: Section;
  name: string;
  by: Party;
  status: string;
  asset_id: string | null;
  note: string | null;
  content?: unknown;
  created_at?: string | null;
};

const AG_STATUS: Record<string, AgStatus> = {
  draft: "Draft",
  waiting_for_client: "Waiting for client",
  accepted: "Accepted",
  approved: "Approved",
  cancelled: "Cancelled",
};
const ITEM_STATUS: Record<string, ItemStatus> = {
  draft: "Draft",
  awaiting_review: "Awaiting review",
  approved: "Approved",
  needs_changes: "Needs changes",
  saved: "Saved",
};

const fullName = (first: string | null, last: string | null, fallback: string) =>
  [first, last].filter(Boolean).join(" ") || fallback;

const num = (v: string | number | null | undefined): number | undefined =>
  v === null || v === undefined ? undefined : Number(v);

function toAgreement(r: SummaryRow, items: ItemRow[] = []): Agreement {
  return {
    id: r.id,
    title: r.title,
    status: AG_STATUS[r.status] ?? "Draft",
    createdAt: new Date(r.created_at).getTime(),
    providerName: fullName(r.provider_first_name, r.provider_last_name, r.provider_email),
    providerEmail: r.provider_email,
    clientName: fullName(r.client_first_name, r.client_last_name, r.client_email),
    clientEmail: r.client_email,
    providerPhone: r.provider_phone ?? undefined,
    clientPhone: r.client_phone ?? undefined,
    itemCount: Number(r.item_count),
    approvedCount: Number(r.approved_item_count),
    changesCount: Number(r.changes_count),
    pendingCount: Number(r.pending_count),
    clientApprovedAt: r.client_approved_at ? new Date(r.client_approved_at).getTime() : undefined,
    providerApprovedAt: r.provider_approved_at
      ? new Date(r.provider_approved_at).getTime()
      : undefined,
    myRole: (r.my_role as ProjectRole | undefined) ?? undefined,
    myDesignation: r.my_designation ?? null,
    canViewFinancials: r.can_view_financials,
    memberCount: num(r.member_count),
    billingType: (r.billing_type as BillingType | undefined) ?? undefined,
    amountCents: num(r.amount_cents),
    currency: r.currency,
    hourlyRateCents: num(r.hourly_rate_cents),
    depositCents: num(r.deposit_cents),
    paymentTerms: r.payment_terms ?? undefined,
    taxPercent: num(r.tax_percent),
    approvedCrValueCents: num(r.approved_cr_value_cents),
    effectiveValueCents: num(r.effective_value_cents),
    crCount: num(r.cr_count),
    openCrCount: num(r.open_cr_count),
    items: items.map((i) => ({
      id: i.id,
      section: i.section,
      name: i.name,
      by: i.by,
      status: ITEM_STATUS[i.status] ?? "Draft",
      assetId: i.asset_id ?? undefined,
      note: i.note ?? undefined,
      content: i.content ?? undefined,
      createdAt: i.created_at ? new Date(i.created_at).getTime() : undefined,
    })),
  };
}

export async function listAgreements(): Promise<Agreement[]> {
  const { agreements } = await api<{ agreements: SummaryRow[] }>("/agreements");
  return agreements.map((r) => toAgreement(r));
}

export async function fetchAgreement(
  id: string,
): Promise<{ agreement: Agreement; side: Party; myRole: ProjectRole; canViewFinancials: boolean }> {
  const data = await api<{
    agreement: SummaryRow;
    items: ItemRow[];
    side: Party;
    myRole?: ProjectRole;
    myDesignation?: string | null;
    canViewFinancials?: boolean;
    lastRemindedAt?: string | null;
  }>(`/agreements/${encodeURIComponent(id)}`);
  const agreement = toAgreement(data.agreement, data.items);
  agreement.myRole = data.myRole ?? agreement.myRole;
  agreement.myDesignation = data.myDesignation ?? agreement.myDesignation ?? null;
  agreement.canViewFinancials = data.canViewFinancials ?? agreement.canViewFinancials;
  if (data.lastRemindedAt) agreement.lastRemindedAt = new Date(data.lastRemindedAt).getTime();
  return {
    agreement,
    side: data.side,
    myRole: data.myRole ?? "owner",
    canViewFinancials: data.canViewFinancials ?? true,
  };
}

export type CommercialInput = {
  billingType?: BillingType;
  amountCents?: number | null;
  currency?: string;
  hourlyRateCents?: number | null;
  depositCents?: number | null;
  paymentTerms?: string | null;
  taxPercent?: number | null;
};

/** Who the creator is on the new project: the provider naming the client, or the client naming the provider. */
export type Counterpart =
  | { clientUserId: string }
  | { providerUserId: string }
  | { clientEmail: string }
  | { providerEmail: string };

export async function createAgreement(
  title: string,
  counterpart: string | Counterpart,
  commercials: CommercialInput = {},
): Promise<string> {
  const other = typeof counterpart === "string" ? { clientUserId: counterpart } : counterpart;
  const { agreement } = await api<{ agreement: { id: string } }>("/agreements", {
    method: "POST",
    body: JSON.stringify({ title, ...other, ...commercials }),
  });
  return agreement.id;
}

/** Provider: update commercial terms before the client signs off. */
export const updateCommercials = (id: string, input: CommercialInput) =>
  api(`/agreements/${id}/commercials`, { method: "PATCH", body: JSON.stringify(input) });

/** One recorded payment. Only the provider and the client can read or change these. */
export type Payment = {
  id: string;
  paidOn: string;
  amountCents: number;
  currency: string;
  method: string;
  proof: string;
  description: string;
  createdBy?: string | null | undefined;
  createdAt?: string | undefined;
};

export type PaymentInput = {
  paidOn: string;
  amountCents: number;
  method: string;
  proof?: string | undefined;
  description?: string | undefined;
};

export async function listPayments(id: string): Promise<Payment[]> {
  const { payments } = await api<{ payments: Payment[] }>(`/agreements/${id}/payments`);
  return payments;
}

export const addPayment = (id: string, input: PaymentInput) =>
  api<{ payment: Payment }>(`/agreements/${id}/payments`, {
    method: "POST",
    body: JSON.stringify(input),
  });

export const deletePayment = (id: string, paymentId: string) =>
  api(`/agreements/${id}/payments/${paymentId}`, { method: "DELETE" });

export const renameAgreement = (id: string, title: string) =>
  api(`/agreements/${id}`, { method: "PATCH", body: JSON.stringify({ title }) });

export const changeCounterpart = (id: string, email: string) =>
  api<{ agreement: unknown }>(`/agreements/${id}/counterpart`, {
    method: "PATCH",
    body: JSON.stringify({ email }),
  });

const STATUS_WIRE = {
  "Waiting for client": "waiting_for_client",
  Accepted: "accepted",
  Cancelled: "cancelled",
} as const;

/** Provider: send / cancel. Client: accept. */
export const setAgreementStatus = (id: string, status: keyof typeof STATUS_WIRE) =>
  api(`/agreements/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status: STATUS_WIRE[status] }),
  });

export const addItem = (
  id: string,
  item: { section: Section; name: string; assetId?: string | undefined; content?: unknown },
) => api(`/agreements/${id}/items`, { method: "POST", body: JSON.stringify(item) });

/** Client review decision. A note is required when asking for changes. */
export const reviewItem = (
  id: string,
  itemId: string,
  status: "Approved" | "Needs changes",
  note?: string,
) =>
  api(`/agreements/${id}/items/${itemId}`, {
    method: "PATCH",
    body: JSON.stringify({ status: status === "Approved" ? "approved" : "needs_changes", note }),
  });

/** Provider: rename, replace the file on, or rewrite the content of a draft / flagged item. */
export const replaceItem = (
  id: string,
  itemId: string,
  patch: { name?: string | undefined; assetId?: string | undefined; content?: unknown },
) => api(`/agreements/${id}/items/${itemId}`, { method: "PATCH", body: JSON.stringify(patch) });

export const removeItem = (id: string, itemId: string) =>
  api(`/agreements/${id}/items/${itemId}`, { method: "DELETE" });

/** Email whoever the agreement is waiting on. The server allows one reminder per 24 hours. */
export const remindParty = (id: string) =>
  api(`/agreements/${id}/remind`, { method: "POST", body: "{}" });

export const REMINDER_COOLDOWN_MS = 24 * 60 * 60 * 1000;

/** Provider: permanently remove a draft or cancelled agreement (and its stored files). */
export const deleteAgreement = (id: string) => api(`/agreements/${id}`, { method: "DELETE" });

/** Client: email the provider the flagged items and notes. */
export const requestChanges = (id: string) =>
  api(`/agreements/${id}/request-changes`, { method: "POST", body: "{}" });

/** Provider: send fixed items back for another review. */
export const resubmit = (id: string) =>
  api(`/agreements/${id}/resubmit`, { method: "POST", body: "{}" });

/** Client sign-off (optionally approving every pending item at once). */
export const approveAgreement = (id: string, approveAll = false) =>
  api(`/agreements/${id}/approve`, { method: "POST", body: JSON.stringify({ approveAll }) });

/** Provider counter-signature: makes the agreement final. */
export const countersign = (id: string) =>
  api(`/agreements/${id}/countersign`, { method: "POST", body: "{}" });

// ─── Project team ────────────────────────────────────────────────────────────

type MemberWire = {
  user_id: string;
  email: string;
  first_name: string;
  last_name: string;
  role: string;
  designation?: string;
  status: string;
  account_status?: string;
  can_view_financials: boolean;
  created_at?: string;
};

const toMember = (m: MemberWire): ProjectMember => ({
  userId: m.user_id,
  email: m.email,
  firstName: m.first_name,
  lastName: m.last_name,
  role: m.role as ProjectRole,
  designation: m.designation,
  status: m.status as ProjectMember["status"],
  accountStatus: m.account_status as ProjectMember["accountStatus"],
  canViewFinancials: m.can_view_financials,
  createdAt: m.created_at ? new Date(m.created_at).getTime() : undefined,
});

export async function listProjectMembers(id: string): Promise<ProjectMember[]> {
  const { members } = await api<{ members: MemberWire[] }>(`/agreements/${id}/members`);
  return members.map(toMember);
}

export type AddMemberInput = {
  email: string;
  firstName?: string;
  lastName?: string;
  role?: "developer" | "viewer";
  /** Display label, 1-60 characters; defaults from the role when omitted. */
  designation?: string;
  sendEmail?: boolean;
};

export async function addProjectMember(id: string, input: AddMemberInput) {
  return api<{
    member: MemberWire;
    created: boolean;
    emailed: boolean;
    inviteUrl?: string;
    message: string;
  }>(`/agreements/${id}/members`, { method: "POST", body: JSON.stringify(input) });
}

export const updateProjectMember = (
  id: string,
  userId: string,
  patch: { role?: "developer" | "viewer"; status?: "active" | "invited"; designation?: string },
) => api(`/agreements/${id}/members/${userId}`, { method: "PATCH", body: JSON.stringify(patch) });

export const removeProjectMember = (id: string, userId: string) =>
  api(`/agreements/${id}/members/${userId}`, { method: "DELETE" });

// ─── Change requests ────────────────────────────────────────────────────────

type CrWire = {
  id: string;
  agreement_id: string;
  number: number;
  display_id: string;
  title: string;
  description: string;
  status: string;
  priority: CrPriority;
  raised_by: string;
  raised_by_email?: string;
  raised_by_first_name?: string | null;
  raised_by_last_name?: string | null;
  assigned_to?: string | null;
  assigned_to_email?: string | null;
  assigned_to_first_name?: string | null;
  assigned_to_last_name?: string | null;
  price_delta_cents?: string | number | null;
  currency?: string;
  eta_days?: number | null;
  decision_note?: string | null;
  provider_decision_at?: string | null;
  client_accepted_at?: string | null;
  created_at: string;
  updated_at: string;
};

const CR_STATUS: Record<string, CrStatus> = {
  submitted: "Submitted",
  approved: "Approved",
  rejected: "Rejected",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

const CR_WIRE_STATUS: Record<string, string> = {
  "In progress": "in_progress",
  Completed: "completed",
  Cancelled: "cancelled",
};

const toCr = (r: CrWire): ChangeRequest => ({
  id: r.id,
  agreementId: r.agreement_id,
  number: r.number,
  displayId: r.display_id,
  title: r.title,
  description: r.description,
  status: CR_STATUS[r.status] ?? "Submitted",
  priority: r.priority,
  raisedBy: r.raised_by,
  raisedByName:
    [r.raised_by_first_name, r.raised_by_last_name].filter(Boolean).join(" ") || r.raised_by_email,
  raisedByEmail: r.raised_by_email ?? undefined,
  assignedTo: r.assigned_to ?? undefined,
  assignedToName:
    [r.assigned_to_first_name, r.assigned_to_last_name].filter(Boolean).join(" ") ||
    r.assigned_to_email ||
    undefined,
  assignedToEmail: r.assigned_to_email ?? undefined,
  priceDeltaCents: num(r.price_delta_cents),
  currency: r.currency,
  etaDays: r.eta_days ?? undefined,
  decisionNote: r.decision_note ?? undefined,
  providerDecisionAt: r.provider_decision_at
    ? new Date(r.provider_decision_at).getTime()
    : undefined,
  clientAcceptedAt: r.client_accepted_at ? new Date(r.client_accepted_at).getTime() : undefined,
  createdAt: new Date(r.created_at).getTime(),
  updatedAt: new Date(r.updated_at).getTime(),
});

/**
 * Change requests that still need someone to act on them: submitted (waiting for the provider), approved (work not
 * started) and in progress. Same set as the server's `open_cr_count`; completed, rejected and cancelled are closed.
 */
export const OPEN_CR_STATUSES: readonly CrStatus[] = ["Submitted", "Approved", "In progress"];

export const openChangeRequestCount = (
  requests: readonly Pick<ChangeRequest, "status">[],
): number => requests.filter((r) => OPEN_CR_STATUSES.includes(r.status)).length;

export async function listChangeRequests(id: string, status?: string): Promise<ChangeRequest[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  const { changeRequests } = await api<{ changeRequests: CrWire[] }>(
    `/agreements/${id}/change-requests${qs}`,
  );
  return changeRequests.map(toCr);
}

export type ChangeRequestInput = {
  title: string;
  description: string;
  priority?: CrPriority;
  priceDeltaCents?: number;
  etaDays?: number;
  assignedTo?: string;
};

export async function createChangeRequest(
  id: string,
  input: ChangeRequestInput,
): Promise<ChangeRequest> {
  const { changeRequest } = await api<{ changeRequest: CrWire }>(
    `/agreements/${id}/change-requests`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
  return toCr(changeRequest);
}

export async function fetchChangeRequest(crId: string): Promise<{
  changeRequest: ChangeRequest;
  events: CrEvent[];
  attachments: CrAttachment[];
  myRole: ProjectRole;
}> {
  const data = await api<{
    changeRequest: CrWire;
    events: Array<{
      id: string;
      type: string;
      payload: Record<string, unknown>;
      actor_email?: string | null;
      actor_first_name?: string | null;
      created_at: string;
    }>;
    attachments: Array<{
      id: string;
      filename: string;
      mime_type: string;
      size_bytes: number;
      kind: string;
      public_url?: string | null;
      created_at: string;
    }>;
    myRole: ProjectRole;
  }>(`/change-requests/${crId}`);
  return {
    changeRequest: toCr(data.changeRequest),
    events: data.events.map((e) => ({
      id: e.id,
      type: e.type,
      payload: e.payload,
      actorEmail: e.actor_email ?? undefined,
      actorName: e.actor_first_name ?? undefined,
      createdAt: new Date(e.created_at).getTime(),
    })),
    attachments: data.attachments.map((a) => ({
      id: a.id,
      filename: a.filename,
      mimeType: a.mime_type,
      sizeBytes: a.size_bytes,
      kind: a.kind,
      publicUrl: a.public_url ?? undefined,
      createdAt: new Date(a.created_at).getTime(),
    })),
    myRole: data.myRole,
  };
}

export const updateChangeRequest = (
  crId: string,
  patch: Partial<ChangeRequestInput> & { etaDays?: number | null; assignedTo?: string | null },
) => api(`/change-requests/${crId}`, { method: "PATCH", body: JSON.stringify(patch) });

export const approveChangeRequest = (crId: string, note?: string) =>
  api(`/change-requests/${crId}/approve`, { method: "POST", body: JSON.stringify({ note }) });

export const rejectChangeRequest = (crId: string, note: string) =>
  api(`/change-requests/${crId}/reject`, { method: "POST", body: JSON.stringify({ note }) });

export const acceptChangeRequest = (crId: string) =>
  api(`/change-requests/${crId}/accept`, { method: "POST", body: "{}" });

export const assignChangeRequest = (crId: string, assignedTo: string | null) =>
  api(`/change-requests/${crId}/assign`, { method: "POST", body: JSON.stringify({ assignedTo }) });

export const setChangeRequestStatus = (
  crId: string,
  status: "In progress" | "Completed" | "Cancelled",
) =>
  api(`/change-requests/${crId}/status`, {
    method: "POST",
    body: JSON.stringify({ status: CR_WIRE_STATUS[status] }),
  });

export type ProviderLink = {
  link_id: string;
  provider_user_id: string;
  email: string;
  first_name: string;
  last_name: string;
  business_name: string | null;
  phone?: string | null;
  linked_at: string;
};

export async function listMyProviders(): Promise<ProviderLink[]> {
  const res = await api<{ providers?: ProviderLink[] }>("/clients/my-providers");
  return res.providers ?? [];
}

/** Load one agreement from the API; call `refresh()` after any change. */
export function useAgreement(id: string | undefined) {
  const [agreement, setAgreement] = useState<Agreement | undefined>();
  const [side, setSide] = useState<Party>("provider");
  const [myRole, setMyRole] = useState<ProjectRole>("owner");
  const [canViewFinancials, setCanViewFinancials] = useState(true);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!id) {
      setAgreement(undefined);
      setReady(true);
      return;
    }
    try {
      const r = await fetchAgreement(id);
      setAgreement(r.agreement);
      setSide(r.side);
      setMyRole(r.myRole);
      setCanViewFinancials(r.canViewFinancials);
      setError(null);
    } catch (err) {
      setAgreement(undefined);
      setError(err instanceof Error ? err.message : "Could not load agreement");
    } finally {
      setReady(true);
    }
  }, [id]);

  useEffect(() => {
    setReady(false);
    void refresh();
  }, [refresh]);

  return { agreement, side, myRole, canViewFinancials, ready, error, refresh };
}

/** Signed-in user, read after mount (localStorage isn't available during SSR). */
export function useSessionUser(): { user: SessionUser | null; ready: boolean } {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setUser(getStoredUser());
    setReady(true);
  }, []);
  return { user, ready };
}
