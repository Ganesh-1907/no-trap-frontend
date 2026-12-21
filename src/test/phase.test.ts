import { describe, expect, it } from "vitest";
import { phaseOf } from "@/components/workspace";
import type { Agreement } from "@/lib/agreements";

/**
 * Pins the review-cycle logic that decides each agreement's label and whose turn it is. The revisions work will move
 * status handling onto revisions, so Revision 1 must keep producing exactly these answers.
 */
const ag = (over: Partial<Agreement>): Agreement => ({
  id: "NT0000001",
  title: "Test",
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
  ...over,
});

describe("phaseOf (Revision 1 status logic)", () => {
  it("draft is the provider's to finish", () => {
    expect(phaseOf(ag({ status: "Draft" }))).toMatchObject({ label: "Draft", waitingOn: "provider" });
  });

  it("a sent agreement waits for the client to accept", () => {
    expect(phaseOf(ag({ status: "Waiting for client" }))).toMatchObject({ label: "Awaiting client acceptance", waitingOn: "client" });
  });

  it("accepted + items still to review: client is reviewing", () => {
    expect(phaseOf(ag({ status: "Accepted", pendingCount: 2 }))).toMatchObject({ label: "Client reviewing", waitingOn: "client" });
  });

  it("accepted + nothing pending: waiting for the client's sign-off", () => {
    expect(phaseOf(ag({ status: "Accepted" }))).toMatchObject({ label: "Awaiting client sign-off", waitingOn: "client" });
  });

  it("flagged items put the ball with the provider", () => {
    expect(phaseOf(ag({ status: "Accepted", changesCount: 1, pendingCount: 3 }))).toMatchObject({ label: "Changes requested", waitingOn: "provider", tone: "danger" });
  });

  it("client sign-off means the provider countersigns next (and wins over flagged items)", () => {
    expect(phaseOf(ag({ status: "Accepted", clientApprovedAt: 1, changesCount: 1 }))).toMatchObject({ label: "Ready to countersign", waitingOn: "provider" });
  });

  it("approved and cancelled agreements wait on nobody", () => {
    expect(phaseOf(ag({ status: "Approved" }))).toMatchObject({ label: "Approved by both", waitingOn: null, tone: "good" });
    expect(phaseOf(ag({ status: "Cancelled" }))).toMatchObject({ label: "Cancelled", waitingOn: null });
  });

  it("an unexpected status is shown as-is and waits on nobody", () => {
    expect(phaseOf(ag({ status: "Something else" as Agreement["status"] }))).toMatchObject({ label: "Something else", waitingOn: null });
  });
});
