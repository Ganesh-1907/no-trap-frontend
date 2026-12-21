import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OPEN_CR_STATUSES,
  openChangeRequestCount,
  type CrStatus,
  type Item,
} from "@/lib/agreements";
import {
  clearSentFingerprint,
  flaggedFingerprint,
  readSentFingerprint,
  writeSentFingerprint,
} from "@/lib/review-sent";

describe("openChangeRequestCount", () => {
  const rows = (...statuses: CrStatus[]) => statuses.map((status) => ({ status }));

  it("counts submitted, approved and in-progress requests, and nothing else", () => {
    expect(OPEN_CR_STATUSES).toEqual(["Submitted", "Approved", "In progress"]);
    expect(
      openChangeRequestCount(
        rows("Submitted", "Approved", "In progress", "Completed", "Rejected", "Cancelled"),
      ),
    ).toBe(3);
  });

  it("counts a lone submitted request", () => {
    expect(openChangeRequestCount(rows("Submitted"))).toBe(1);
    expect(openChangeRequestCount([])).toBe(0);
  });
});

describe("review-sent fingerprint", () => {
  const item = (over: Partial<Item>): Item => ({
    id: "i1",
    section: "Documentation",
    name: "Doc",
    by: "provider",
    status: "Awaiting review",
    ...over,
  });
  beforeEach(() => localStorage.clear());

  it("is empty when nothing is flagged and changes when a flag or its note changes", () => {
    expect(flaggedFingerprint([item({})])).toBe("");
    const one = flaggedFingerprint([item({ status: "Needs changes", note: "a" })]);
    expect(one).not.toBe("");
    expect(flaggedFingerprint([item({ status: "Needs changes", note: "b" })])).not.toBe(one);
    expect(
      flaggedFingerprint([
        item({ status: "Needs changes", note: "a" }),
        item({ id: "i2", status: "Needs changes", note: "x" }),
      ]),
    ).not.toBe(one);
  });

  it("does not depend on the order of the items", () => {
    const a = item({ id: "a", status: "Needs changes", note: "1" });
    const b = item({ id: "b", status: "Needs changes", note: "2" });
    expect(flaggedFingerprint([a, b])).toBe(flaggedFingerprint([b, a]));
  });

  it("remembers what was sent per agreement", () => {
    expect(readSentFingerprint("u1", "NT1")).toBeNull();
    writeSentFingerprint("u1", "NT1", "fp");
    expect(readSentFingerprint("u1", "NT1")).toBe("fp");
    expect(readSentFingerprint("u1", "NT2")).toBeNull();
  });

  it("keeps each person's memory apart on a shared device", () => {
    writeSentFingerprint("u1", "NT1", "fp");
    expect(readSentFingerprint("u2", "NT1")).toBeNull();
    writeSentFingerprint("u2", "NT1", "other");
    expect(readSentFingerprint("u1", "NT1")).toBe("fp");
    clearSentFingerprint("u1", "NT1");
    expect(readSentFingerprint("u1", "NT1")).toBeNull();
    expect(readSentFingerprint("u2", "NT1")).toBe("other");
  });

  describe("when storage is unavailable", () => {
    afterEach(() => vi.restoreAllMocks());

    it("reads as nothing sent, and writing or clearing does not throw", () => {
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
        throw new DOMException("denied", "SecurityError");
      });
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new DOMException("full", "QuotaExceededError");
      });
      vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
        throw new DOMException("denied", "SecurityError");
      });
      expect(readSentFingerprint("u1", "NT1")).toBeNull();
      expect(() => writeSentFingerprint("u1", "NT1", "fp")).not.toThrow();
      expect(() => clearSentFingerprint("u1", "NT1")).not.toThrow();
    });
  });
});
