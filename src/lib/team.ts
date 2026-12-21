import type { ProjectMember } from "./agreements";

// Pure helpers for the Team tab. Network calls stay in `agreements.ts` (listProjectMembers & co).

/** Suggestions for the designation field. It is a display label only: free text is allowed. */
export const DESIGNATION_SUGGESTIONS = [
  "Owner",
  "Developer",
  "Incharge manager",
  "Tester",
  "Designer",
  "QA",
  "Viewer",
] as const;

export const DESIGNATION_MAX = 60;

/** Trimmed designation, or a message the user can act on. Mirrors the server (`trim().min(1).max(60)`). */
export function validateDesignation(
  raw: string,
): { ok: true; value: string } | { ok: false; message: string } {
  const value = raw.trim();
  if (!value) return { ok: false, message: "Enter a designation, for example Tester." };
  if (value.length > DESIGNATION_MAX) {
    return { ok: false, message: `Designation must be ${DESIGNATION_MAX} characters or fewer.` };
  }
  return { ok: true, value };
}

export const isEmail = (raw: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim());

/** What the person can do in the project, as shown next to their designation. */
export function permissionLabel(role: ProjectMember["role"]): string {
  switch (role) {
    case "owner":
      return "Owner";
    case "client":
      return "Client";
    case "developer":
      return "Can edit";
    default:
      return "Read only";
  }
}

export const memberName = (m: Pick<ProjectMember, "firstName" | "lastName" | "email">): string =>
  [m.firstName, m.lastName].filter(Boolean).join(" ") || m.email;

/** Invited to NoTrap but has not set up the account yet. */
export const isPending = (m: Pick<ProjectMember, "status" | "accountStatus">): boolean =>
  m.status === "invited" || m.accountStatus === "invited";
