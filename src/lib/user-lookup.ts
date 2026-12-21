import { useEffect, useState } from "react";
import { lookupUser, type LookedUpUser } from "@/lib/api";
import { isEmail } from "@/lib/team";

/**
 * Privacy rule for every person picker: nobody is listed or suggested until their whole email address is typed.
 * The server enforces the same rule (`POST /users/lookup` matches exactly), so a partial email finds nobody.
 */

export type EmailLookup =
  /** Nothing typed. */
  | { state: "idle" }
  /** Something typed that is not a whole email address yet: never sent to the server. */
  | { state: "partial" }
  | { state: "searching" }
  | { state: "found"; user: LookedUpUser }
  | { state: "none" }
  | { state: "error"; message: string };

const normalize = (raw: string) => raw.trim().toLowerCase();

/** Look the typed email up once it is a whole address, after a short pause in typing. Stale answers are dropped. */
export function useExactEmailLookup(email: string, delayMs = 300): EmailLookup {
  const q = normalize(email);
  const valid = isEmail(q);
  const [answer, setAnswer] = useState<{ q: string; result: EmailLookup } | null>(null);

  useEffect(() => {
    if (!valid) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      lookupUser(q)
        .then((user) => {
          if (!cancelled)
            setAnswer({ q, result: user ? { state: "found", user } : { state: "none" } });
        })
        .catch((e: unknown) => {
          if (!cancelled)
            setAnswer({
              q,
              result: {
                state: "error",
                message: e instanceof Error ? e.message : "Could not look that email up.",
              },
            });
        });
    }, delayMs);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [q, valid, delayMs]);

  if (!q) return { state: "idle" };
  if (!valid) return { state: "partial" };
  return answer && answer.q === q ? answer.result : { state: "searching" };
}

export const personName = (u: Pick<LookedUpUser, "firstName" | "lastName" | "email">) =>
  `${u.firstName ?? ""} ${u.lastName ?? ""}`.trim() || u.email;
