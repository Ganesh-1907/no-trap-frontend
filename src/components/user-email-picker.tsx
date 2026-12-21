import { type ReactNode, type Ref } from "react";
import { CheckCircle2, Loader2, UserRound } from "lucide-react";
import { appBtnSmall, appInput } from "@/components/app-shell";
import type { LookedUpUser } from "@/lib/api";
import { personName, type EmailLookup } from "@/lib/user-lookup";

/**
 * Privacy rule for every person picker: nobody is listed or suggested until their whole email address is typed.
 * The server enforces the same rule (`POST /users/lookup` matches exactly), so a partial email finds nobody.
 */

/** Whether a found person can be picked here; when not, the message says why (or hides who they are). */
export type PickVerdict = { ok: true } | { ok: false; message?: ReactNode };

/**
 * An email box with a one-row "dropdown" under it: the person whose email matches exactly, ready to pick.
 * Typing part of an email shows a hint and no people. Once someone is picked, a card replaces the box.
 */
export function UserEmailPicker({
  id,
  label = "Email",
  email,
  onEmailChange,
  lookup,
  selected,
  onSelect,
  verdict = () => ({ ok: true }),
  noMatch,
  inputRef,
  invalid,
  describedBy,
  required,
  disabled,
  labelClassName = "block text-sm font-medium text-app-ink",
}: {
  id: string;
  label?: string;
  email: string;
  onEmailChange: (value: string) => void;
  lookup: EmailLookup;
  selected: LookedUpUser | null;
  onSelect: (user: LookedUpUser | null) => void;
  verdict?: (user: LookedUpUser) => PickVerdict;
  /** Shown when no account has that email (or the match cannot be picked and its verdict has no message). */
  noMatch?: ReactNode;
  inputRef?: Ref<HTMLInputElement>;
  invalid?: boolean;
  describedBy?: string | undefined;
  required?: boolean;
  disabled?: boolean;
  labelClassName?: string;
}) {
  const hintId = `${id}-lookup`;

  if (selected) {
    return (
      <div>
        <p className={labelClassName} id={`${id}-label`}>
          {label}
        </p>
        <div
          className="mt-1 flex flex-wrap items-center justify-between gap-3 rounded-md border border-app-accent bg-app-accent-soft/60 px-3 py-2"
          aria-labelledby={`${id}-label`}
          role="group"
          data-testid="picker-selected"
        >
          <div className="flex min-w-0 items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-app-accent" aria-hidden />
            <div className="min-w-0">
              <p className="truncate font-semibold text-app-ink">{personName(selected)}</p>
              <p className="app-muted truncate text-sm">
                {selected.email}
                {selected.accountStatus === "invited" ? " · invited, not signed up yet" : ""}
              </p>
            </div>
          </div>
          <button
            type="button"
            className={appBtnSmall}
            disabled={disabled}
            aria-label={`Change ${label.toLowerCase()} (${personName(selected)} selected)`}
            onClick={() => onSelect(null)}
          >
            Change
          </button>
        </div>
      </div>
    );
  }

  const found = lookup.state === "found" ? lookup.user : null;
  const v = found ? verdict(found) : null;
  const describedByIds =
    [describedBy, lookup.state === "idle" ? undefined : hintId].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div>
      <label htmlFor={id} className={labelClassName}>
        {label}
      </label>
      <input
        id={id}
        ref={inputRef}
        type="email"
        inputMode="email"
        autoComplete="off"
        spellCheck={false}
        value={email}
        placeholder="Their full email address"
        aria-invalid={invalid || undefined}
        aria-describedby={describedByIds}
        aria-required={required || undefined}
        disabled={disabled}
        onChange={(e) => onEmailChange(e.target.value)}
        className={`${appInput} mt-1`}
      />
      {lookup.state === "idle" ? null : (
        <div id={hintId} aria-live="polite" className="mt-1">
          {lookup.state === "partial" ? (
            <p className="app-muted text-xs">
              Type the whole email address. For privacy, people are only shown when their email
              matches exactly.
            </p>
          ) : lookup.state === "searching" ? (
            <p className="app-muted flex items-center gap-1.5 text-xs">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Looking up that email…
            </p>
          ) : lookup.state === "error" ? (
            <p className="text-xs text-destructive">{lookup.message}</p>
          ) : found && v?.ok ? (
            <ul
              className="rounded-md border border-app-line bg-app-surface shadow-sm"
              aria-label="Matching person"
            >
              <li>
                <button
                  type="button"
                  onClick={() => onSelect(found)}
                  disabled={disabled}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-md px-3 py-2 text-left hover:bg-app-accent-soft focus-visible:bg-app-accent-soft"
                  aria-label={`Select ${personName(found)} (${found.email})`}
                >
                  <UserRound className="h-4 w-4 shrink-0 text-app-muted" aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-app-ink">
                      {personName(found)}
                    </span>
                    <span className="app-muted block truncate text-sm">
                      {found.email}
                      {found.accountStatus === "invited" ? " · invited, not signed up yet" : ""}
                    </span>
                  </span>
                </button>
              </li>
            </ul>
          ) : found && v && !v.ok && v.message ? (
            <div className="text-xs text-app-ink">{v.message}</div>
          ) : (
            <div className="app-muted text-xs">{noMatch ?? "No account has this email."}</div>
          )}
        </div>
      )}
    </div>
  );
}
