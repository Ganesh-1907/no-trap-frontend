import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { appBtnGhost, appBtnPrimary, appInput } from "@/components/app-shell";
import { useConfirmDialog } from "@/components/confirm-dialog";
import { useProject } from "@/components/project-shell";
import { addPayment, deletePayment, listPayments, type Payment } from "@/lib/agreements";
import { formatMoney, parseMoneyToCents } from "@/lib/money";

const today = () => new Date().toISOString().slice(0, 10);

const showDate = (value: string) => {
  const d = new Date(value.includes("T") ? value : `${value}T00:00:00`);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString();
};

const isLink = (value: string) => /^https?:\/\//i.test(value);

const errorText = (err: unknown) =>
  err instanceof Error && err.message ? err.message : "Something went wrong";

/**
 * Payments recorded against a project. The project shell shows this tab only to the provider and the client;
 * the guard here also covers opening the URL directly, and the server refuses the data to everyone else.
 */
export function PaymentsTab() {
  const { project, canViewFinancials } = useProject();
  if (!canViewFinancials) {
    return (
      <section className="w-full rounded-lg border border-app-line bg-app-surface p-6">
        <h2 className="app-h2 font-display">Payments</h2>
        <p className="app-text-sm app-muted mt-2">
          Payments are visible only to the client and the service provider.
        </p>
      </section>
    );
  }
  return <PaymentsPanel />;
}

function PaymentsPanel() {
  const { project } = useProject();
  const currency = project.currency ?? "USD";
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { ask, dialog } = useConfirmDialog();

  const [paidOn, setPaidOn] = useState(today);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("");
  const [proof, setProof] = useState("");
  const [description, setDescription] = useState("");

  const reload = useCallback(async () => {
    try {
      setPayments(await listPayments(project.id));
      setLoadError(null);
    } catch (err) {
      setLoadError(errorText(err));
    }
  }, [project.id]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function add(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const cents = parseMoneyToCents(amount);
    if (!paidOn) return setError("Choose the payment date.");
    if (cents === null || cents <= 0) return setError("Enter the amount that was paid.");
    if (!method.trim()) return setError("Enter how the payment was made.");
    setBusy(true);
    try {
      await addPayment(project.id, {
        paidOn,
        amountCents: cents,
        method: method.trim(),
        proof: proof.trim() || undefined,
        description: description.trim() || undefined,
      });
      setAmount("");
      setProof("");
      setDescription("");
      setPaidOn(today());
      await reload();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  function remove(payment: Payment) {
    ask({
      title: "Delete this payment?",
      description: `${formatMoney(payment.amountCents, currency)} on ${showDate(payment.paidOn)}`,
      confirmLabel: "Delete",
      destructive: true,
      onConfirm: () => {
        setBusy(true);
        setError(null);
        deletePayment(project.id, payment.id)
          .then(reload)
          .catch((err: unknown) => setError(errorText(err)))
          .finally(() => setBusy(false));
      },
    });
  }

  const total = (payments ?? []).reduce((sum, p) => sum + p.amountCents, 0);

  return (
    <section className="w-full" aria-label="Payments">
      <div className="rounded-lg border border-app-line bg-app-surface">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-app-line px-4 py-4 sm:px-6">
          <div>
            <h2 className="app-h2 font-display">Payments</h2>
            <p className="app-text-sm app-muted mt-1">
              Record the money received for this project — date, amount, how it was paid, proof and
              a note. Only the client and the service provider can see this page.
            </p>
          </div>
          {payments && payments.length > 0 ? (
            <p className="app-text-sm text-app-ink">
              Total paid: <strong className="font-semibold">{formatMoney(total, currency)}</strong>
            </p>
          ) : null}
        </div>

        <div className="px-4 py-5 sm:px-6">
          <h3 className="app-h3 font-display">Add a payment</h3>
          <form
            onSubmit={(e) => void add(e)}
            className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          >
            <label className="text-xs font-medium text-muted-foreground">
              Date
              <input
                type="date"
                value={paidOn}
                onChange={(e) => setPaidOn(e.target.value)}
                className={`${appInput} mt-1`}
                required
              />
            </label>
            <label className="text-xs font-medium text-muted-foreground">
              Money
              <input
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                inputMode="decimal"
                placeholder="500.00"
                className={`${appInput} mt-1`}
                required
              />
            </label>
            <label className="text-xs font-medium text-muted-foreground">
              Payment mode
              <input
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                placeholder="Bank transfer, UPI, cash…"
                className={`${appInput} mt-1`}
                required
              />
            </label>
            <label className="text-xs font-medium text-muted-foreground">
              Proof
              <input
                value={proof}
                onChange={(e) => setProof(e.target.value)}
                placeholder="Receipt no. or link"
                className={`${appInput} mt-1`}
              />
            </label>
            <label className="text-xs font-medium text-muted-foreground sm:col-span-2 lg:col-span-3">
              Description
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Advance, milestone 1, final settlement…"
                className={`${appInput} mt-1`}
              />
            </label>
            <div className="flex items-end">
              <button type="submit" disabled={busy} className={`${appBtnPrimary} w-full`}>
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Plus className="h-4 w-4" aria-hidden />
                )}
                Add payment
              </button>
            </div>
          </form>
          {error ? (
            <p role="alert" className="mt-3 text-sm font-medium text-destructive">
              {error}
            </p>
          ) : null}
        </div>

        <div className="border-t border-app-line px-4 py-5 sm:px-6">
          {loadError ? (
            <p role="alert" className="text-sm font-medium text-destructive">
              {loadError}
            </p>
          ) : payments === null ? (
            <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading payments…
            </p>
          ) : payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-app-line text-xs uppercase tracking-wide text-muted-foreground">
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Date
                    </th>
                    <th scope="col" className="py-2 pr-4 text-right font-medium">
                      Money
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Payment mode
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Proof
                    </th>
                    <th scope="col" className="py-2 pr-4 font-medium">
                      Description
                    </th>
                    <th scope="col" className="py-2 text-right font-medium">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((payment) => (
                    <tr key={payment.id} className="border-b border-app-line/70 last:border-0">
                      <td className="whitespace-nowrap py-3 pr-4 text-app-ink">
                        {showDate(payment.paidOn)}
                      </td>
                      <td className="whitespace-nowrap py-3 pr-4 text-right font-semibold text-app-ink">
                        {formatMoney(payment.amountCents, currency)}
                      </td>
                      <td className="py-3 pr-4 text-app-ink">{payment.method}</td>
                      <td className="max-w-48 break-words py-3 pr-4 text-app-muted">
                        {payment.proof ? (
                          isLink(payment.proof) ? (
                            <a
                              href={payment.proof}
                              target="_blank"
                              rel="noreferrer"
                              className="text-primary underline underline-offset-2"
                            >
                              View proof
                            </a>
                          ) : (
                            payment.proof
                          )
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="max-w-64 break-words py-3 pr-4 text-app-muted">
                        {payment.description || "—"}
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => remove(payment)}
                          disabled={busy}
                          className={appBtnGhost}
                          aria-label={`Delete payment from ${showDate(payment.paidOn)}`}
                        >
                          <Trash2 className="h-4 w-4" aria-hidden /> Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      {dialog}
    </section>
  );
}
