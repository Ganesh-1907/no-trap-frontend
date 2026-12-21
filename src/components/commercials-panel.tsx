import { useEffect, useState } from "react";
import { Loader2, Pencil, X } from "lucide-react";
import { updateCommercials, type Agreement, type BillingType } from "@/lib/agreements";
import {
  BILLING_LABEL,
  CURRENCIES,
  centsToInput,
  formatMoney,
  parseMoneyToCents,
} from "@/lib/money";

const btnPrimary =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50";
const btnGhost =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-border bg-background px-3 text-sm font-semibold text-foreground transition hover:border-primary hover:text-primary disabled:opacity-50";
const field =
  "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none placeholder:text-muted-foreground focus:border-primary";

export function CommercialsPanel({
  agreement,
  canEdit,
  onSaved,
}: {
  agreement: Agreement;
  canEdit: boolean;
  onSaved: () => Promise<unknown> | void;
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [billingType, setBillingType] = useState<BillingType>(agreement.billingType ?? "fixed");
  const [amount, setAmount] = useState(centsToInput(agreement.amountCents));
  const [currency, setCurrency] = useState(agreement.currency ?? "USD");
  const [hourlyRate, setHourlyRate] = useState(centsToInput(agreement.hourlyRateCents));
  const [deposit, setDeposit] = useState(centsToInput(agreement.depositCents));
  const [paymentTerms, setPaymentTerms] = useState(agreement.paymentTerms ?? "");
  const [taxPercent, setTaxPercent] = useState(
    agreement.taxPercent === undefined ? "" : String(agreement.taxPercent),
  );

  useEffect(() => {
    setBillingType(agreement.billingType ?? "fixed");
    setAmount(centsToInput(agreement.amountCents));
    setCurrency(agreement.currency ?? "USD");
    setHourlyRate(centsToInput(agreement.hourlyRateCents));
    setDeposit(centsToInput(agreement.depositCents));
    setPaymentTerms(agreement.paymentTerms ?? "");
    setTaxPercent(agreement.taxPercent === undefined ? "" : String(agreement.taxPercent));
  }, [agreement]);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await updateCommercials(agreement.id, {
        billingType,
        amountCents: parseMoneyToCents(amount),
        currency: currency.toUpperCase(),
        hourlyRateCents: parseMoneyToCents(hourlyRate),
        depositCents: parseMoneyToCents(deposit),
        paymentTerms: paymentTerms.trim() || null,
        taxPercent: taxPercent.trim() === "" ? null : Number(taxPercent),
      });
      setEditing(false);
      await onSaved();
    } catch (e2) {
      setError(e2 instanceof Error ? e2.message : "Could not save the commercial terms");
    } finally {
      setBusy(false);
    }
  }

  const currencyCode = agreement.currency ?? "USD";

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Info
          label="Billing type"
          value={BILLING_LABEL[agreement.billingType ?? "fixed"] ?? "Fixed price"}
        />
        <Info label="Contract value" value={formatMoney(agreement.amountCents, currencyCode)} />
        <Info
          label="Approved changes"
          value={formatMoney(agreement.approvedCrValueCents ?? 0, currencyCode)}
        />
        <Info
          label="Effective value"
          value={formatMoney(
            agreement.effectiveValueCents ??
              (agreement.amountCents ?? 0) + (agreement.approvedCrValueCents ?? 0),
            currencyCode,
          )}
          strong
        />
        {agreement.billingType === "hourly" && (
          <Info label="Hourly rate" value={formatMoney(agreement.hourlyRateCents, currencyCode)} />
        )}
        <Info label="Deposit" value={formatMoney(agreement.depositCents, currencyCode)} />
        <Info
          label="Tax"
          value={agreement.taxPercent === undefined ? "—" : `${agreement.taxPercent}%`}
        />
      </div>

      <div>
        <p className="text-xs font-medium text-muted-foreground">Payment terms</p>
        <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
          {agreement.paymentTerms || "—"}
        </p>
        <p className="mt-2 text-[11px] text-muted-foreground">
          Payment milestones, invoices and paid/unpaid tracking are a later phase. For now this
          records the agreed value and terms.
        </p>
      </div>

      {canEdit && !editing && (
        <button type="button" onClick={() => setEditing(true)} className={btnGhost}>
          <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit commercial terms
        </button>
      )}

      {canEdit && editing && (
        <form
          onSubmit={(e) => void save(e)}
          className="rounded-xl border border-border bg-muted/20 p-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">Commercial terms</h3>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-foreground"
              aria-label="Close"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <label className="text-xs font-medium text-muted-foreground">
              Billing type
              <select
                value={billingType}
                onChange={(e) => setBillingType(e.target.value as BillingType)}
                className={field}
              >
                <option value="fixed">Fixed price</option>
                <option value="hourly">Hourly</option>
                <option value="retainer">Retainer</option>
              </select>
            </label>
            <label className="text-xs font-medium text-muted-foreground">
              Contract value
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="decimal"
                placeholder="5000.00"
                className={field}
              />
            </label>
            <label className="text-xs font-medium text-muted-foreground">
              Currency
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className={field}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            {billingType === "hourly" && (
              <label className="text-xs font-medium text-muted-foreground">
                Hourly rate
                <input
                  value={hourlyRate}
                  onChange={(e) => setHourlyRate(e.target.value)}
                  inputMode="decimal"
                  placeholder="75.00"
                  className={field}
                />
              </label>
            )}
            <label className="text-xs font-medium text-muted-foreground">
              Deposit
              <input
                value={deposit}
                onChange={(e) => setDeposit(e.target.value)}
                inputMode="decimal"
                placeholder="1000.00"
                className={field}
              />
            </label>
            <label className="text-xs font-medium text-muted-foreground">
              Tax %
              <input
                value={taxPercent}
                onChange={(e) => setTaxPercent(e.target.value)}
                inputMode="decimal"
                placeholder="0"
                className={field}
              />
            </label>
          </div>
          <label className="mt-3 block text-xs font-medium text-muted-foreground">
            Payment terms
            <textarea
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="50% advance, 50% on delivery. Payment due within 14 days of invoice."
              className={`${field} resize-none`}
            />
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button type="submit" disabled={busy} className={btnPrimary}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              Save terms
            </button>
            <button type="button" className={btnGhost} onClick={() => setEditing(false)}>
              Cancel
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-2 text-xs font-medium text-destructive">
              {error}
            </p>
          )}
        </form>
      )}

      {!canEdit && (
        <p className="text-xs text-muted-foreground">
          Commercial terms are locked after the client signs off. Raise a change request for any
          price change.
        </p>
      )}
    </div>
  );
}

function Info({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-background p-3">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p
        className={`mt-1 break-words text-sm ${strong ? "font-bold text-foreground" : "font-semibold text-foreground"}`}
      >
        {value}
      </p>
    </div>
  );
}
