import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectProvider } from "@/components/project-shell";
import { PaymentsTab } from "@/components/payments-panel";
import type { Agreement, Payment } from "@/lib/agreements";

const mocks = vi.hoisted(() => ({
  listPayments: vi.fn(),
  addPayment: vi.fn(),
  deletePayment: vi.fn(),
}));

vi.mock("@/lib/agreements", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/agreements")>()),
  listPayments: mocks.listPayments,
  addPayment: mocks.addPayment,
  deletePayment: mocks.deletePayment,
}));

const project = (over: Partial<Agreement> = {}): Agreement => ({
  id: "NT0000042",
  title: "Website rebuild",
  status: "Draft",
  items: [],
  createdAt: 0,
  providerName: "P",
  providerEmail: "p@example.test",
  clientName: "C",
  clientEmail: "c@example.test",
  itemCount: 0,
  approvedCount: 0,
  changesCount: 0,
  pendingCount: 0,
  myRole: "owner",
  currency: "USD",
  ...over,
});

const payment: Payment = {
  id: "pay-1",
  paidOn: "2026-02-14",
  amountCents: 50000,
  currency: "USD",
  method: "Bank transfer",
  proof: "Receipt 42",
  description: "Advance",
};

function renderTab(canViewFinancials = true, over: Partial<Agreement> = {}) {
  render(
    <ProjectProvider value={{ project: project(over), refresh: async () => {}, canViewFinancials }}>
      <PaymentsTab />
    </ProjectProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.listPayments.mockResolvedValue([]);
  mocks.deletePayment.mockResolvedValue({ ok: true });
});

describe("PaymentsTab", () => {
  it("is hidden content for developers: it shows a restricted note and never asks for payments", async () => {
    renderTab(false, { myRole: "developer" });
    expect(
      screen.getByText(/payments are visible only to the client and the service provider/i),
    ).toBeInTheDocument();
    expect(mocks.listPayments).not.toHaveBeenCalled();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("lists recorded payments with date, money, mode, proof and description", async () => {
    mocks.listPayments.mockResolvedValue([payment]);
    renderTab();
    expect(await screen.findByText("Bank transfer")).toBeInTheDocument();
    expect(
      screen.getByText(new Date("2026-02-14T00:00:00").toLocaleDateString()),
    ).toBeInTheDocument();
    expect(screen.getAllByText("$500.00").length).toBeGreaterThan(0);
    expect(screen.getByText("Receipt 42")).toBeInTheDocument();
    expect(screen.getByText("Advance")).toBeInTheDocument();
    expect(screen.getByText(/total paid:/i)).toHaveTextContent("$500.00");
  });

  it("adds a payment and reloads the table", async () => {
    mocks.listPayments.mockResolvedValueOnce([]).mockResolvedValue([payment]);
    mocks.addPayment.mockResolvedValue({ payment });
    renderTab();

    expect(await screen.findByText("No payments recorded yet.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Money"), { target: { value: "500" } });
    fireEvent.change(screen.getByLabelText("Payment mode"), {
      target: { value: "Bank transfer" },
    });
    fireEvent.change(screen.getByLabelText("Proof"), { target: { value: "Receipt 42" } });
    fireEvent.change(screen.getByLabelText("Description"), { target: { value: "Advance" } });
    fireEvent.click(screen.getByRole("button", { name: /add payment/i }));

    await waitFor(() =>
      expect(mocks.addPayment).toHaveBeenCalledWith("NT0000042", {
        paidOn: expect.any(String),
        amountCents: 50000,
        method: "Bank transfer",
        proof: "Receipt 42",
        description: "Advance",
      }),
    );
    expect(await screen.findByText("Bank transfer")).toBeInTheDocument();
  });
});
