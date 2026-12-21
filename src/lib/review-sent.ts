import type { Item } from "@/lib/agreements";

// The server records that the client sent their change requests (an email and an event) but keeps the flagged items
// as they are until the provider resubmits, and exposes no "already sent" flag. So this device remembers what was
// sent: a fingerprint of the flagged items and their notes. Flag another item or edit a note and the fingerprint
// changes, which makes "Send change requests" available again for what the provider has not seen.

// Keyed by person as well as agreement: on a shared browser, what one account sent is not what another has sent.
const key = (userId: string, agreementId: string) => `notrap:changes-sent:${userId}:${agreementId}`;

/** A stable fingerprint of the items currently flagged "Needs changes" (empty when none are). */
export function flaggedFingerprint(items: readonly Item[]): string {
  return items
    .filter((i) => i.status === "Needs changes")
    .map((i) => `${i.id}\u0000${i.note ?? ""}`)
    .sort()
    .join("\u0001");
}

/** What was last sent for this agreement on this device, or null. Browser only: call it from an effect. */
export function readSentFingerprint(userId: string, agreementId: string): string | null {
  try {
    return localStorage.getItem(key(userId, agreementId));
  } catch {
    return null;
  }
}

export function writeSentFingerprint(
  userId: string,
  agreementId: string,
  fingerprint: string,
): void {
  try {
    localStorage.setItem(key(userId, agreementId), fingerprint);
  } catch {
    // Private mode or storage full: the button just stays available.
  }
}

/** Forget it: nothing is flagged any more (the provider resubmitted), so a later flag is a new request. */
export function clearSentFingerprint(userId: string, agreementId: string): void {
  try {
    localStorage.removeItem(key(userId, agreementId));
  } catch {
    // Nothing to clean up.
  }
}
