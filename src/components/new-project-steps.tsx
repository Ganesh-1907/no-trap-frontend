import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  Briefcase,
  Check,
  CheckCircle2,
  FileText,
  ListChecks,
  Loader2,
  Receipt,
  Send,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { AgreementItemsStep, type ItemRow } from "@/components/agreement-items-step";
import { AppSplitShell, appBtnGhost, appBtnPrimary, appInput } from "@/components/app-shell";
import { useConfirmDialog } from "@/components/confirm-dialog";
import { ProjectProvider } from "@/components/project-shell";
import { ScopeTab } from "@/components/scope-tab";
import { TeamTab } from "@/components/team-tab";
import { isEmail } from "@/lib/team";
import {
  changeCounterpart,
  createAgreement,
  renameAgreement,
  setAgreementStatus,
  updateCommercials,
  useAgreement,
  type Agreement,
  type BillingType,
  type CommercialInput,
  type Item,
} from "@/lib/agreements";
import { BILLING_LABEL, CURRENCIES, centsToInput, parseMoneyToCents } from "@/lib/money";

/** The five steps of the project wizard, used both to create a project and to edit one. */
export const NEW_PROJECT_STEPS: { label: string; icon: LucideIcon }[] = [
  { label: "Basic details", icon: UserRound },
  { label: "Commercial terms", icon: Receipt },
  { label: "Documents", icon: FileText },
  { label: "Scope of Work", icon: ListChecks },
  { label: "Team", icon: Users },
];

/** Left-hand step list: a tick on finished steps, the current one highlighted. */
export function StepRail({ step }: { step: number }) {
  return (
    <nav aria-label="Steps" className="py-2 md:py-4">
      <ol className="flex overflow-x-auto md:flex-col">
        {NEW_PROJECT_STEPS.map(({ label, icon: Icon }, i) => {
          const current = i === step;
          const done = i < step;
          return (
            <li key={label} className="min-w-0 shrink-0 md:shrink">
              <span
                aria-current={current ? "step" : undefined}
                className={`flex min-h-14 items-center gap-3 border-b-2 px-4 text-sm md:border-b-0 md:border-l-4 md:px-6 ${
                  current
                    ? "border-app-accent bg-app-accent-soft font-semibold text-app-accent-ink"
                    : done
                      ? "border-transparent text-app-ink"
                      : "border-transparent text-app-muted"
                }`}
              >
                {done ? (
                  <Check className="h-4 w-4 shrink-0 text-app-accent" aria-hidden="true" />
                ) : (
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                )}
                <span className="whitespace-nowrap md:whitespace-normal">
                  <span className="sr-only">
                    Step {i + 1}
                    {done ? " (done)" : ""}:{" "}
                  </span>
                  {label}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

const MAX_TITLE = 200;

type IAm = "provider" | "client";

type FieldId =
  | "project-role"
  | "project-name"
  | "project-client"
  | "amount"
  | "hourly-rate"
  | "deposit"
  | "tax-percent";
type FieldErrors = Partial<Record<FieldId, string>>;

/** A money field: empty is fine; anything else must be a plain non-negative number ("1500", "1,500.50", "$1500"). */
function moneyError(label: string, raw: string): string | null {
  const value = raw.trim();
  if (value === "") return null;
  const plain = value.replace(/[\s,$€£₹]/g, "");
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(plain) || parseMoneyToCents(plain) === null)
    return `${label} must be a number, like 1500 or 1500.50.`;
  if (plain.startsWith("-")) return `${label} can't be negative.`;
  return null;
}

/** The input attributes that tie a field to its error message. */
function invalidProps(id: FieldId, hasHint: boolean, error: string | undefined) {
  const described = [hasHint ? `${id}-hint` : null, error ? `${id}-error` : null]
    .filter(Boolean)
    .join(" ");
  return {
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": described || undefined,
  };
}

function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-app-ink">
        {label}
      </label>
      {children}
      {hint ? (
        <p id={`${id}-hint`} className="app-text-sm app-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} role="alert" className="app-text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const toRow = (i: Item): ItemRow => ({
  id: i.id,
  section: i.section,
  name: i.name,
  created_at: new Date(i.createdAt ?? Date.now()).toISOString(),
  asset_id: i.assetId ?? null,
  status: i.status,
  content: i.content ?? null,
});

const FORM_ID = "project-wizard-form";

const STEP_FIELDS: FieldId[][] = [
  ["project-role", "project-client", "project-name"],
  ["amount", "hourly-rate", "deposit", "tax-percent"],
];

/**
 * The full-page project wizard: Basic details, Commercial terms, Documents, Scope of Work and Team.
 *
 * Documents and voice recordings both go in the Documents step, which accepts any common file type.
 * Creating: the draft project is saved when the Commercial terms step is left, because uploads need its id.
 * "Create project" on the last step only finishes; it never sends anything to the client. Editing (`existing`):
 * the same steps, filled in. The other side's email can be changed until the client signs off.
 */
export function ProjectWizard({ existing }: { existing?: Agreement | undefined }) {
  const navigate = useNavigate();
  const editing = !!existing;
  /**
   * The only way to name the other side: type their email. They are linked on the spot and get an email with a
   * sign-up link (no account yet) or a sign-in link.
   */
  const [clientEmail, setClientEmail] = useState("");
  const [providerEmail, setProviderEmail] = useState("");
  /** The other side of an existing project, until the client signs off. */
  const existingCounterpart = existing
    ? existing.myRole === "client"
      ? existing.providerEmail
      : existing.clientEmail
    : "";
  const [counterpartEmail, setCounterpartEmail] = useState(existingCounterpart);
  const [savedCounterpart, setSavedCounterpart] = useState(existingCounterpart);
  const [iAm, setIAm] = useState<IAm | "">(
    existing ? (existing.myRole === "client" ? "client" : "provider") : "",
  );
  const [title, setTitle] = useState(existing?.title ?? "");
  const [billingType, setBillingType] = useState<BillingType>(existing?.billingType ?? "fixed");
  const [amount, setAmount] = useState(centsToInput(existing?.amountCents));
  const [hourlyRate, setHourlyRate] = useState(centsToInput(existing?.hourlyRateCents));
  const [currency, setCurrency] = useState(existing?.currency ?? "USD");
  const [deposit, setDeposit] = useState(centsToInput(existing?.depositCents));
  const [paymentTerms, setPaymentTerms] = useState(existing?.paymentTerms ?? "");
  const [taxPercent, setTaxPercent] = useState(
    existing?.taxPercent === undefined ? "" : String(existing.taxPercent),
  );
  const [step, setStep] = useState(0);
  const [projectId, setProjectId] = useState<string | null>(existing?.id ?? null);
  /** What the server has for the title and commercials, so Next only saves what changed. */
  const [savedTitle, setSavedTitle] = useState(existing?.title ?? "");
  const [savedCommercials, setSavedCommercials] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [items, setItems] = useState<ItemRow[] | null>(null);
  const scopeApi = useRef<(() => Promise<boolean>) | null>(null);
  const { ask, dialog: confirmDialog } = useConfirmDialog();

  const project = useAgreement(projectId ?? undefined);
  const a = project.agreement;
  const created = projectId !== null;
  const isOwner = created ? project.myRole === "owner" || (!a && iAm === "provider") : true;
  const canEdit = a
    ? a.status === "Draft" ||
      a.status === "Waiting for client" ||
      (a.status === "Accepted" && !a.clientApprovedAt)
    : existing
      ? existing.status === "Draft" ||
        existing.status === "Waiting for client" ||
        (existing.status === "Accepted" && !existing.clientApprovedAt)
      : true;

  useEffect(() => {
    if (a && items === null) setItems(a.items.map(toRow));
  }, [a, items]);

  /** A new project has no `existing` prop, so fill the other side's email once the draft loads. */
  useEffect(() => {
    if (editing || !a || savedCounterpart) return;
    const email = iAm === "client" ? a.providerEmail : a.clientEmail;
    if (!email) return;
    setCounterpartEmail(email);
    setSavedCounterpart(email);
  }, [a, editing, iAm, savedCounterpart]);

  /** Clear one field's error as soon as the person edits it. */
  const clearFieldError = (id: FieldId) =>
    setFieldErrors((prev) => {
      if (!prev[id]) return prev;
      const { [id]: _gone, ...rest } = prev;
      return rest;
    });

  /** The other side's name, shown beside the editable email once the project exists. */
  function counterpartName(): string {
    if (!a) return "";
    return iAm === "client" ? a.providerName : a.clientName;
  }

  function validate(s: number): FieldErrors {
    const errors: FieldErrors = {};
    if (s === 0) {
      if (!iAm)
        errors["project-role"] = "Choose whether you are the service provider or the client.";
      if (iAm && (!created || canEdit)) {
        const email = !created
          ? (iAm === "provider" ? clientEmail : providerEmail).trim()
          : counterpartEmail.trim();
        if (!email)
          errors["project-client"] =
            iAm === "provider"
              ? "Enter your client's email address."
              : "Enter your service provider's email address.";
        else if (!isEmail(email)) errors["project-client"] = "Enter a valid email address.";
      }
      const name = title.trim();
      if (!name) errors["project-name"] = "Enter a project name.";
      else if (name.length > MAX_TITLE)
        errors["project-name"] = `Project name must be ${MAX_TITLE} characters or fewer.`;
    }
    if (s === 1) {
      if (billingType === "hourly") {
        const e = moneyError("Hourly rate", hourlyRate);
        if (e) errors["hourly-rate"] = e;
      } else {
        const e = moneyError("Amount", amount);
        if (e) errors["amount"] = e;
      }
      const depositErr = moneyError("Deposit", deposit);
      if (depositErr) errors["deposit"] = depositErr;
      const tax = taxPercent.trim();
      if (tax !== "" && !(Number(tax) >= 0 && Number(tax) <= 100))
        errors["tax-percent"] = "Tax must be a number between 0 and 100.";
    }
    return errors;
  }

  /** For a new project: only what the person filled in is sent, so untouched terms change nothing. */
  function filledCommercials(): CommercialInput {
    const out: CommercialInput = {};
    const amountCents = billingType === "hourly" ? null : parseMoneyToCents(amount);
    const hourlyRateCents = billingType === "hourly" ? parseMoneyToCents(hourlyRate) : null;
    const depositCents = parseMoneyToCents(deposit);
    const terms = paymentTerms.trim();
    const tax = taxPercent.trim();
    const filled =
      amountCents != null ||
      hourlyRateCents != null ||
      depositCents != null ||
      terms !== "" ||
      tax !== "" ||
      billingType !== "fixed" ||
      currency !== "USD";
    if (!filled) return out;
    out.billingType = billingType;
    out.currency = currency;
    if (amountCents != null) out.amountCents = amountCents;
    if (hourlyRateCents != null) out.hourlyRateCents = hourlyRateCents;
    if (depositCents != null) out.depositCents = depositCents;
    if (terms) out.paymentTerms = terms;
    if (tax !== "") out.taxPercent = Number(tax);
    return out;
  }

  /** For an existing project: every field, empty ones as null, so clearing a field clears it on the server. */
  function allCommercials(): CommercialInput {
    return {
      billingType,
      currency,
      amountCents: billingType === "hourly" ? null : parseMoneyToCents(amount),
      hourlyRateCents: billingType === "hourly" ? parseMoneyToCents(hourlyRate) : null,
      depositCents: parseMoneyToCents(deposit),
      paymentTerms: paymentTerms.trim() || null,
      taxPercent: taxPercent.trim() === "" ? null : Number(taxPercent),
    };
  }

  // The commercials the edit page started from, so an untouched step 2 saves nothing.
  useEffect(() => {
    if (existing && savedCommercials === null)
      setSavedCommercials(JSON.stringify(allCommercials()));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing]);

  /** Leaving the Scope of Work step: save the edits still waiting for autosave. False = stay, something failed. */
  async function flushScope(): Promise<boolean> {
    if (step !== 3 || !scopeApi.current) return true;
    setBusy(true);
    try {
      const ok = await scopeApi.current();
      if (!ok)
        setError("Some scope items could not be saved. Fix the messages above, then try again.");
      return ok;
    } finally {
      setBusy(false);
    }
  }

  async function next() {
    setError(null);
    if (step === 3 && !(await flushScope())) return;
    if (step <= 1) {
      const errors = validate(step);
      setFieldErrors(errors);
      const first = STEP_FIELDS[step]!.find((id) => errors[id]);
      if (first) {
        document.getElementById(first === "project-role" ? "i-am-provider" : first)?.focus();
        return;
      }
    }
    setBusy(true);
    try {
      if (step === 0 && created && isOwner && canEdit && title.trim() !== savedTitle) {
        await renameAgreement(projectId!, title.trim());
        setSavedTitle(title.trim());
        await project.refresh();
      }
      if (
        step === 0 &&
        created &&
        isOwner &&
        canEdit &&
        counterpartEmail.trim().toLowerCase() !== savedCounterpart.toLowerCase()
      ) {
        const email = counterpartEmail.trim().toLowerCase();
        await changeCounterpart(projectId!, email);
        setSavedCounterpart(email);
        await project.refresh();
      }
      if (step === 1) {
        if (!created) {
          const id = await createAgreement(
            title.trim(),
            iAm === "client"
              ? { providerEmail: providerEmail.trim().toLowerCase() }
              : { clientEmail: clientEmail.trim().toLowerCase() },
            filledCommercials(),
          );
          setProjectId(id);
          setSavedTitle(title.trim());
          setSavedCommercials(JSON.stringify(allCommercials()));
          toast.success("Draft saved. Add the documents next.");
        } else if (isOwner) {
          const now = JSON.stringify(allCommercials());
          if (now !== savedCommercials) {
            await updateCommercials(projectId!, allCommercials());
            setSavedCommercials(now);
            await project.refresh();
          }
        }
      }
      setStep((s) => Math.min(s + 1, NEW_PROJECT_STEPS.length - 1));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save this step");
    } finally {
      setBusy(false);
    }
  }

  async function back() {
    setError(null);
    if (step === 3 && !(await flushScope())) return;
    setFieldErrors({});
    setStep((s) => Math.max(0, s - 1));
  }

  async function finish() {
    setError(null);
    if (step === 3 && !(await flushScope())) return;
    toast.success(editing ? "Changes saved." : "Project created.");
    void navigate({ to: "/projects" });
  }

  function send() {
    if (!a) return;
    ask({
      title: `Send "${title.trim() || a.title}" to ${a.clientName}?`,
      confirmLabel: "Send",
      onConfirm: () => {
        setBusy(true);
        setError(null);
        setAgreementStatus(a.id, "Waiting for client")
          .then(() => {
            toast.success("Sent to your client.");
            void navigate({ to: "/projects/$id/agreement", params: { id: a.id } });
          })
          .catch((e: unknown) => setError(e instanceof Error ? e.message : "Could not send"))
          .finally(() => setBusy(false));
      },
    });
  }

  const rows = items ?? [];
  const onAdded = (added: ItemRow[]) => setItems((prev) => [...(prev ?? []), ...added]);
  const onRemoved = (rid: string) => setItems((prev) => (prev ?? []).filter((r) => r.id !== rid));
  const last = step === NEW_PROJECT_STEPS.length - 1;
  const lockedCommercials = created && (!isOwner || !canEdit);
  const lockedTitle = created && (!isOwner || !canEdit);
  const ownerOnlyNote = (text: string) => (
    <p className="rounded-md border border-app-line bg-app-canvas p-4 text-sm text-app-ink">
      {text}
    </p>
  );
  const loadingProject =
    created && !project.ready ? (
      <p className="flex items-center gap-2 text-app-muted" role="status">
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Loading the project…
      </p>
    ) : null;

  return (
    <AppSplitShell rail={<StepRail step={step} />}>
      <div className="flex min-h-full flex-col">
        <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="app-h1 font-display">{editing ? "Edit Agreement" : "New project"}</h1>
            {editing && existing ? (
              <p className="app-text-sm app-muted mt-1">
                <span className="font-mono font-semibold text-app-ink">{existing.id}</span> ·{" "}
                {existing.clientName}
              </p>
            ) : null}
          </div>
          {editing && a?.status === "Draft" && isOwner ? (
            <button type="button" className={appBtnPrimary} disabled={busy} onClick={send}>
              <Send className="h-4 w-4" aria-hidden="true" /> Send to client
            </button>
          ) : null}
        </header>

        <div className="flex flex-1 flex-col">
          {/* Steps 1-2 are a form (Enter moves on); the upload and team steps have forms of their own inside. */}
          <div className="flex-1 space-y-6">
            <form
              id={FORM_ID}
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                void next();
              }}
            >
              {step === 0 ? (
                <section aria-labelledby="step-title" className="max-w-3xl space-y-5">
                  <h2 id="step-title" className="app-h3 font-display">
                    Basic details
                  </h2>
                  <fieldset
                    aria-describedby={
                      fieldErrors["project-role"] ? "project-role-error" : undefined
                    }
                    className="space-y-2"
                    disabled={created}
                  >
                    <legend className="mb-1.5 block text-sm font-semibold text-app-ink">
                      Your role in this project
                    </legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(
                        [
                          {
                            value: "provider",
                            label: "I am the service provider",
                            Icon: Briefcase,
                          },
                          { value: "client", label: "I am the client", Icon: UserRound },
                        ] as const
                      ).map(({ value, label, Icon }) => {
                        const checked = iAm === value;
                        return (
                          <label
                            key={value}
                            htmlFor={`i-am-${value}`}
                            className={`relative flex min-h-24 flex-col items-center justify-center gap-2 rounded-lg border p-4 text-center text-sm transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-app-accent ${
                              created ? "cursor-default" : "cursor-pointer"
                            } ${
                              checked
                                ? "border-app-accent bg-app-accent/5 text-app-accent-ink"
                                : `border-app-line bg-app-surface text-app-ink ${created ? "opacity-60" : "hover:border-app-accent"}`
                            }`}
                          >
                            <input
                              id={`i-am-${value}`}
                              type="radio"
                              name="i-am"
                              value={value}
                              checked={checked}
                              onChange={() => {
                                setIAm(value);
                                clearFieldError("project-role");
                                clearFieldError("project-client");
                              }}
                              className="sr-only"
                            />
                            {checked ? (
                              <CheckCircle2
                                className="absolute left-2 top-2 h-5 w-5 text-app-accent"
                                aria-hidden="true"
                              />
                            ) : null}
                            <Icon className="h-7 w-7" aria-hidden="true" />
                            <span className="font-medium">{label}</span>
                          </label>
                        );
                      })}
                    </div>
                    {fieldErrors["project-role"] ? (
                      <p
                        id="project-role-error"
                        role="alert"
                        className="app-text-sm font-medium text-destructive"
                      >
                        {fieldErrors["project-role"]}
                      </p>
                    ) : null}
                  </fieldset>

                  {created && iAm ? (
                    <Field
                      id="project-client"
                      label={iAm === "client" ? "Service provider" : "Client"}
                      hint="They get an email with a link to sign up or sign in. You can change this until the client signs off."
                      error={fieldErrors["project-client"]}
                    >
                      <input
                        id="project-client"
                        type="email"
                        value={counterpartEmail}
                        onChange={(e) => {
                          setCounterpartEmail(e.target.value);
                          clearFieldError("project-client");
                        }}
                        disabled={!canEdit}
                        placeholder="name@example.com"
                        className={appInput}
                        {...invalidProps("project-client", true, fieldErrors["project-client"])}
                      />
                      {counterpartName() ? (
                        <p className="app-text-sm app-muted mt-1">Added as {counterpartName()}.</p>
                      ) : null}
                    </Field>
                  ) : null}

                  {!created && iAm ? (
                    <Field
                      id="project-client"
                      label={iAm === "client" ? "Service provider email" : "Client email"}
                      hint="They get an email with a link to sign up or sign in."
                      error={fieldErrors["project-client"]}
                    >
                      <input
                        id="project-client"
                        type="email"
                        value={iAm === "client" ? providerEmail : clientEmail}
                        onChange={(e) => {
                          if (iAm === "client") setProviderEmail(e.target.value);
                          else setClientEmail(e.target.value);
                          clearFieldError("project-client");
                        }}
                        {...invalidProps("project-client", true, fieldErrors["project-client"])}
                        aria-required="true"
                        autoComplete="email"
                        placeholder="name@example.com"
                        className={appInput}
                      />
                    </Field>
                  ) : null}

                  <Field
                    id="project-name"
                    label="Project title"
                    hint={
                      lockedTitle
                        ? "The title can be changed until the client signs off."
                        : `Up to ${MAX_TITLE} characters.`
                    }
                    error={fieldErrors["project-name"]}
                  >
                    <input
                      id="project-name"
                      value={title}
                      onChange={(e) => {
                        setTitle(e.target.value);
                        clearFieldError("project-name");
                      }}
                      {...invalidProps("project-name", true, fieldErrors["project-name"])}
                      disabled={lockedTitle}
                      aria-required="true"
                      autoComplete="off"
                      placeholder="e.g. Website redesign"
                      className={appInput}
                    />
                  </Field>
                </section>
              ) : null}

              {step === 1 ? (
                <section aria-labelledby="step-title" className="max-w-3xl space-y-5">
                  <div>
                    <h2 id="step-title" className="app-h3 font-display">
                      Commercial terms
                    </h2>
                    <p className="app-text-sm app-muted mt-1">
                      {lockedCommercials
                        ? !canEdit
                          ? "The client has signed off. Raise a change request to change the commercial terms."
                          : "The service provider sets the commercial terms."
                        : "All optional. You can change them later until the client signs off."}
                    </p>
                  </div>
                  <fieldset disabled={lockedCommercials} className="grid gap-4 sm:grid-cols-2">
                    <Field id="billing-type" label="Billing type">
                      <select
                        id="billing-type"
                        value={billingType}
                        onChange={(e) => setBillingType(e.target.value as BillingType)}
                        className={appInput}
                      >
                        {(Object.keys(BILLING_LABEL) as BillingType[]).map((k) => (
                          <option key={k} value={k}>
                            {BILLING_LABEL[k]}
                          </option>
                        ))}
                      </select>
                    </Field>
                    <Field id="currency" label="Currency">
                      <select
                        id="currency"
                        value={currency}
                        onChange={(e) => setCurrency(e.target.value)}
                        className={appInput}
                      >
                        {CURRENCIES.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </Field>
                    {billingType === "hourly" ? (
                      <Field
                        id="hourly-rate"
                        label="Hourly rate"
                        error={fieldErrors["hourly-rate"]}
                      >
                        <input
                          id="hourly-rate"
                          inputMode="decimal"
                          value={hourlyRate}
                          onChange={(e) => {
                            setHourlyRate(e.target.value);
                            clearFieldError("hourly-rate");
                          }}
                          {...invalidProps("hourly-rate", false, fieldErrors["hourly-rate"])}
                          className={appInput}
                        />
                      </Field>
                    ) : (
                      <Field id="amount" label="Amount" error={fieldErrors["amount"]}>
                        <input
                          id="amount"
                          inputMode="decimal"
                          value={amount}
                          onChange={(e) => {
                            setAmount(e.target.value);
                            clearFieldError("amount");
                          }}
                          {...invalidProps("amount", false, fieldErrors["amount"])}
                          className={appInput}
                        />
                      </Field>
                    )}
                    <Field id="deposit" label="Deposit" error={fieldErrors["deposit"]}>
                      <input
                        id="deposit"
                        inputMode="decimal"
                        value={deposit}
                        onChange={(e) => {
                          setDeposit(e.target.value);
                          clearFieldError("deposit");
                        }}
                        {...invalidProps("deposit", false, fieldErrors["deposit"])}
                        className={appInput}
                      />
                    </Field>
                    <Field id="tax-percent" label="Tax %" error={fieldErrors["tax-percent"]}>
                      <input
                        id="tax-percent"
                        inputMode="decimal"
                        value={taxPercent}
                        onChange={(e) => {
                          setTaxPercent(e.target.value);
                          clearFieldError("tax-percent");
                        }}
                        {...invalidProps("tax-percent", false, fieldErrors["tax-percent"])}
                        className={appInput}
                      />
                    </Field>
                    <Field id="payment-terms" label="Payment terms">
                      <input
                        id="payment-terms"
                        value={paymentTerms}
                        onChange={(e) => setPaymentTerms(e.target.value)}
                        placeholder="e.g. Net 30"
                        className={appInput}
                      />
                    </Field>
                  </fieldset>
                </section>
              ) : null}
            </form>

            {step === 2 ? (
              <section aria-label="Documents" className="space-y-6">
                {canEdit ? (
                  <p className="app-text-sm app-muted rounded-md border border-app-line bg-app-canvas p-3">
                    Upload PDFs, images, spreadsheets, or audio and video files here. Voice notes
                    and call recordings go here too — there is no separate Voice Records section.
                  </p>
                ) : null}
                {loadingProject ??
                  (isOwner && projectId && canEdit ? (
                    <AgreementItemsStep
                      kind="documents"
                      agreementId={projectId}
                      items={rows}
                      onAdded={onAdded}
                      onRemoved={onRemoved}
                    />
                  ) : (
                    ownerOnlyNote(
                      isOwner
                        ? "The client has signed off. Raise a change request to change the documents."
                        : "The service provider adds the documents. You will review them once they send the agreement to you.",
                    )
                  ))}
              </section>
            ) : null}

            {step === 3 ? (
              <section aria-label="Scope of Work" className="space-y-6">
                {loadingProject ??
                  (isOwner && a ? (
                    <ProjectProvider
                      value={{
                        project: { ...a, myRole: project.myRole },
                        refresh: project.refresh,
                        canViewFinancials: project.canViewFinancials,
                      }}
                    >
                      <ScopeTab flushRef={scopeApi} readOnly={!canEdit} />
                    </ProjectProvider>
                  ) : (
                    ownerOnlyNote(
                      "The service provider writes the scope of work. You will review it once they send the agreement to you.",
                    )
                  ))}
              </section>
            ) : null}

            {step === 4 ? (
              <section aria-label="Team" className="space-y-4">
                {loadingProject ??
                  (isOwner && a ? (
                    <ProjectProvider
                      value={{
                        project: { ...a, myRole: project.myRole },
                        refresh: project.refresh,
                        canViewFinancials: project.canViewFinancials,
                      }}
                    >
                      <TeamTab />
                    </ProjectProvider>
                  ) : (
                    <>
                      <h2 className="app-h3 font-display">Team</h2>
                      {ownerOnlyNote(
                        "The service provider adds developers and other people to the project.",
                      )}
                    </>
                  ))}
              </section>
            ) : null}
          </div>

          {error ? (
            <div
              role="alert"
              className="mt-6 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive"
            >
              {error}
            </div>
          ) : null}

          <div className="mt-8 flex flex-wrap justify-center gap-3 border-t border-app-line pt-6">
            {step === 0 ? (
              <Link to="/projects" className={`${appBtnGhost} min-w-28`}>
                Cancel
              </Link>
            ) : (
              <button
                type="button"
                className={`${appBtnGhost} min-w-28`}
                onClick={() => void back()}
                disabled={busy}
              >
                Back
              </button>
            )}
            <button
              type={step <= 1 ? "submit" : "button"}
              form={step <= 1 ? FORM_ID : undefined}
              onClick={step <= 1 ? undefined : () => void (last ? finish() : next())}
              disabled={busy}
              className={`${appBtnPrimary} min-w-32`}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {last ? (editing ? "Save" : "Create project") : "Next"}
            </button>
          </div>
        </div>
      </div>
      {confirmDialog}
    </AppSplitShell>
  );
}
