import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Check, Loader2, Pencil, Trash2, X } from "lucide-react";
import { useProject } from "@/components/project-shell";
import { appBtnGhost, appBtnPrimary, appBtnSmall, appInput } from "@/components/app-shell";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  addProjectMember,
  listProjectMembers,
  removeProjectMember,
  updateProjectMember,
  type ProjectMember,
} from "@/lib/agreements";
import { UserEmailPicker } from "@/components/user-email-picker";
import { useExactEmailLookup } from "@/lib/user-lookup";
import type { LookedUpUser } from "@/lib/api";
import { presetForDesignation } from "@/lib/projects";
import {
  DESIGNATION_MAX,
  DESIGNATION_SUGGESTIONS,
  isEmail,
  isPending,
  memberName,
  permissionLabel,
  validateDesignation,
} from "@/lib/team";

type Permission = "developer" | "viewer";

const smallBtn = appBtnSmall;
const srOnly = "sr-only";
const label = "block text-sm font-medium text-app-ink";
const chip =
  "inline-flex items-center rounded-full bg-app-accent-soft px-2.5 py-0.5 text-xs font-semibold text-app-accent-ink";

export function TeamTab() {
  const { project, refresh } = useProject();
  const projectId = project.id;
  const isOwner = project.myRole === "owner";

  const [members, setMembers] = useState<ProjectMember[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  /** Text for the always-mounted status region (screen readers). */
  const [announce, setAnnounce] = useState("");
  /** Where focus should go once the next render has put the element on the page. */
  const [focusReq, setFocusReq] = useState<{ target: string; n: number } | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const editInputRef = useRef<HTMLInputElement>(null);
  const editButtons = useRef<Record<string, HTMLButtonElement | null>>({});
  /** Invite links are only returned when someone is added, so they are kept here for this visit (by email). */
  const [inviteLinks, setInviteLinks] = useState<Record<string, string>>({});
  const [copiedFor, setCopiedFor] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [editing, setEditing] = useState<{ userId: string; value: string } | null>(null);
  const [removing, setRemoving] = useState<ProjectMember | null>(null);

  const [email, setEmail] = useState("");
  /** An existing account picked from the exact-email match; new people are invited by email alone. */
  const [picked, setPicked] = useState<LookedUpUser | null>(null);
  const lookup = useExactEmailLookup(picked ? "" : email);
  const [designation, setDesignation] = useState("");
  const [permission, setPermission] = useState<Permission>("developer");
  const [permissionTouched, setPermissionTouched] = useState(false);
  /** The preset the permission select was switched to, while the select still shows that suggestion. */
  const [suggestion, setSuggestion] = useState<{ label: string; role: Permission } | null>(null);
  /** An error about the add-person form itself: shown inside the form, next to the field to fix. */
  const [formError, setFormError] = useState<{
    field: "email" | "designation" | "form";
    message: string;
  } | null>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const designationRef = useRef<HTMLInputElement>(null);

  const ids = {
    list: useId(),
    link: useId(),
    email: useId(),
    des: useId(),
    perm: useId(),
    hint: useId(),
    formError: useId(),
    formHeading: useId(),
  };

  const load = useCallback(async () => {
    try {
      setMembers(await listProjectMembers(projectId));
      setError(null);
    } catch (e) {
      setMembers((prev) => prev ?? []);
      setError(e instanceof Error ? e.message : "Could not load the team.");
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (editing) editInputRef.current?.focus();
  }, [editing?.userId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!focusReq) return;
    if (focusReq.target === "heading") headingRef.current?.focus();
    else editButtons.current[focusReq.target]?.focus();
  }, [focusReq]);

  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );

  /** Run a change, then reload the list and the project (the header badge shows the person's own designation). */
  async function run(key: string, action: () => Promise<void>, failure: string, success: string) {
    if (busy) return false;
    setBusy(key);
    setError(null);
    setNotice(null);
    setAnnounce("");
    try {
      await action();
      await load();
      await refresh().catch(() => {});
      setAnnounce(success);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : failure);
      return false;
    } finally {
      setBusy(null);
    }
  }

  /** Show a form error and move focus to the field it is about (the form itself has nothing to focus). */
  function failForm(field: "email" | "designation" | "form", message: string) {
    setFormError({ field, message });
    if (field === "email") emailRef.current?.focus();
    else if (field === "designation") designationRef.current?.focus();
  }

  /**
   * The designation is only a label. A preset ("Tester") may suggest a permission: the select switches to it and
   * the hint says so. Free text suggests nothing, and a permission the owner picked by hand is never changed.
   */
  function onDesignationChange(value: string) {
    setDesignation(value);
    if (formError?.field === "designation") setFormError(null);
    const preset = permissionTouched ? null : presetForDesignation(value);
    if (preset) {
      setPermission(preset.role);
      setSuggestion({ label: preset.label, role: preset.role });
    } else {
      setSuggestion(null);
    }
  }

  const isMember = (address: string) =>
    (members ?? []).some((m) => m.email.trim().toLowerCase() === address.trim().toLowerCase());

  async function onAdd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setFormError(null);
    const address = picked ? picked.email : email.trim();
    if (!isEmail(address)) return failForm("email", "Enter a valid email address.");
    // Adding an existing member again would rewrite their role on the server (even the client's), so stop here.
    if (isMember(address)) {
      return failForm(
        "email",
        "That person is already on this project. Change their role in the list below.",
      );
    }
    const d = validateDesignation(designation);
    if (!d.ok) return failForm("designation", d.message);
    const input: Parameters<typeof addProjectMember>[1] = {
      email: address,
      designation: d.value,
      role: permission,
    };

    setBusy("add");
    setError(null);
    setNotice(null);
    try {
      const res = await addProjectMember(projectId, input);
      if (res.inviteUrl)
        setInviteLinks((prev) => ({ ...prev, [address.toLowerCase()]: res.inviteUrl! }));
      const text = res.emailed
        ? `Added ${address}. Invite email sent.`
        : `Added ${address}, but the email could not be sent.${
            res.inviteUrl ? " Share the invite link below." : ""
          }`;
      setNotice(text);
      setAnnounce(text);
      setEmail("");
      setPicked(null);
      setDesignation("");
      setPermission("developer");
      setPermissionTouched(false);
      setSuggestion(null);
      await load();
      await refresh().catch(() => {});
    } catch (err) {
      failForm("form", err instanceof Error ? err.message : "Could not add that person.");
    } finally {
      setBusy(null);
    }
  }

  async function saveDesignation(m: ProjectMember) {
    if (!editing) return;
    const d = validateDesignation(editing.value);
    if (!d.ok) return setError(d.message);
    const ok = await run(
      m.userId,
      async () => void (await updateProjectMember(projectId, m.userId, { designation: d.value })),
      "Could not save the designation.",
      `Designation updated for ${memberName(m)}.`,
    );
    if (ok) closeEditor(m.userId);
  }

  function closeEditor(userId: string) {
    setEditing(null);
    setFocusReq((prev) => ({ target: userId, n: (prev?.n ?? 0) + 1 }));
  }

  async function copyLink(m: ProjectMember) {
    const url = inviteLinks[m.email.toLowerCase()];
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      setError("Could not copy the link. It is shown in the box, so you can copy it by hand.");
      return;
    }
    setCopiedFor(m.userId);
    setAnnounce(`Invite link copied for ${memberName(m)}.`);
    if (copyTimer.current) clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopiedFor(null), 2000);
  }

  return (
    <section aria-labelledby="team-tab-heading" className="app-card space-y-6">
      <div>
        <h2
          id="team-tab-heading"
          ref={headingRef}
          tabIndex={-1}
          className="app-h2 font-display outline-none"
        >
          Team
        </h2>
        <p className="app-muted mt-1">
          The designation is a label for the person's job on this project. The permission decides
          what they can do.
        </p>
      </div>

      {error ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="rounded-md border border-app-line bg-app-accent-soft px-3 py-2 text-sm text-app-ink">
          {notice}
        </p>
      ) : null}
      <p role="status" aria-live="polite" data-testid="team-status" className={srOnly}>
        {announce}
      </p>

      {members === null ? (
        <p className="app-muted flex items-center gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading the team…
        </p>
      ) : (
        <ul
          className="divide-y divide-app-line rounded-md border border-app-line"
          aria-label="People on this project"
        >
          {members.map((m) => {
            const name = memberName(m);
            const pending = isPending(m);
            const fixedRole = m.role === "owner" || m.role === "client";
            const isEditing = editing?.userId === m.userId;
            const hasLink = pending && !!inviteLinks[m.email.toLowerCase()];
            const rowBusy = busy === m.userId;
            return (
              <li key={m.userId} className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="font-semibold text-app-ink">{name}</p>
                  {name !== m.email ? (
                    <p className="app-muted break-all text-sm">{m.email}</p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {isEditing ? null : (
                      <span className={chip} data-designation>
                        {m.designation || permissionLabel(m.role)}
                      </span>
                    )}
                    <span
                      className="rounded-full border border-app-line px-2.5 py-0.5 text-xs font-semibold text-app-ink"
                      data-permission
                    >
                      {permissionLabel(m.role)}
                    </span>
                    {pending ? (
                      <span className="rounded-full bg-warning/20 px-2.5 py-0.5 text-xs font-semibold text-app-ink">
                        Pending
                      </span>
                    ) : null}
                  </div>
                  {isEditing && editing ? (
                    <div className="mt-2 flex flex-wrap items-end gap-2">
                      <div>
                        <label htmlFor={`${ids.des}-${m.userId}`} className="sr-only">
                          {`Designation for ${name}`}
                        </label>
                        <input
                          ref={editInputRef}
                          id={`${ids.des}-${m.userId}`}
                          list={ids.list}
                          maxLength={DESIGNATION_MAX + 20}
                          value={editing.value}
                          onChange={(e) => setEditing({ userId: m.userId, value: e.target.value })}
                          className={`${appInput} sm:w-64`}
                        />
                      </div>
                      <button
                        type="button"
                        className={smallBtn}
                        aria-disabled={rowBusy || undefined}
                        aria-label={`Save designation for ${name}`}
                        onClick={() => void saveDesignation(m)}
                      >
                        {rowBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                        ) : (
                          <Check className="h-4 w-4" aria-hidden />
                        )}
                        Save
                      </button>
                      <button
                        type="button"
                        className={smallBtn}
                        aria-label={`Cancel editing designation for ${name}`}
                        onClick={() => {
                          setError(null);
                          closeEditor(m.userId);
                        }}
                      >
                        <X className="h-4 w-4" aria-hidden />
                        Cancel
                      </button>
                    </div>
                  ) : null}
                  {hasLink ? (
                    <div className="mt-2">
                      <label htmlFor={`${ids.link}-${m.userId}`} className="sr-only">
                        {`Invite link for ${name}`}
                      </label>
                      <input
                        id={`${ids.link}-${m.userId}`}
                        readOnly
                        value={inviteLinks[m.email.toLowerCase()]}
                        onFocus={(e) => e.currentTarget.select()}
                        className={`${appInput} sm:max-w-md`}
                      />
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {hasLink ? (
                    <button type="button" className={smallBtn} onClick={() => void copyLink(m)}>
                      {copiedFor === m.userId ? "Copied" : "Copy invite link"}
                    </button>
                  ) : null}
                  {isOwner && !fixedRole ? (
                    <>
                      <label htmlFor={`${ids.perm}-${m.userId}`} className="sr-only">
                        {`Permission for ${name}`}
                      </label>
                      <select
                        id={`${ids.perm}-${m.userId}`}
                        value={m.role}
                        aria-disabled={!!busy || undefined}
                        onChange={(e) => {
                          const role = e.target.value as Permission;
                          if (role !== m.role)
                            void run(
                              m.userId,
                              async () =>
                                void (await updateProjectMember(projectId, m.userId, { role })),
                              "Could not change the permission.",
                              `Role changed for ${name}.`,
                            );
                        }}
                        className="min-h-9 rounded-md border border-app-line bg-app-surface px-2 text-sm text-app-ink"
                      >
                        <option value="developer">Can edit</option>
                        <option value="viewer">Read only</option>
                      </select>
                    </>
                  ) : null}
                  {isOwner && !isEditing ? (
                    <button
                      type="button"
                      className={smallBtn}
                      aria-label={`Edit designation for ${name}`}
                      ref={(el) => {
                        editButtons.current[m.userId] = el;
                      }}
                      aria-disabled={!!busy || undefined}
                      onClick={() => {
                        if (busy) return;
                        setError(null);
                        setEditing({ userId: m.userId, value: m.designation ?? "" });
                      }}
                    >
                      <Pencil className="h-4 w-4" aria-hidden />
                    </button>
                  ) : null}
                  {isOwner && !fixedRole ? (
                    <button
                      type="button"
                      className={`${smallBtn} border-destructive/40 text-destructive hover:border-destructive hover:text-destructive`}
                      aria-label={`Remove ${name}`}
                      aria-disabled={!!busy || undefined}
                      onClick={() => {
                        if (!busy) setRemoving(m);
                      }}
                    >
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <datalist id={ids.list}>
        {DESIGNATION_SUGGESTIONS.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>

      {isOwner ? (
        <form
          onSubmit={(e) => void onAdd(e)}
          noValidate
          aria-labelledby={ids.formHeading}
          className="space-y-4 rounded-md border border-app-line p-4"
        >
          <h3 id={ids.formHeading} className="font-display text-base font-semibold text-app-ink">
            Add person
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <UserEmailPicker
                id={ids.email}
                label="Email"
                labelClassName={label}
                email={email}
                onEmailChange={(value) => {
                  setEmail(value);
                  if (formError?.field === "email") setFormError(null);
                }}
                lookup={lookup}
                selected={picked}
                onSelect={(u) => {
                  setPicked(u);
                  if (u) setEmail(u.email);
                  if (formError?.field === "email") setFormError(null);
                }}
                verdict={(u) =>
                  u.isMe || isMember(u.email)
                    ? { ok: false, message: "That person is already on this project." }
                    : { ok: true }
                }
                noMatch="No account has this email yet. They will get an invite to join."
                inputRef={emailRef}
                invalid={formError?.field === "email"}
                describedBy={formError?.field === "email" ? ids.formError : undefined}
              />
            </div>
            <div>
              <label htmlFor={ids.des} className={label}>
                Designation
              </label>
              <input
                id={ids.des}
                ref={designationRef}
                list={ids.list}
                value={designation}
                aria-invalid={formError?.field === "designation" || undefined}
                aria-describedby={formError?.field === "designation" ? ids.formError : undefined}
                onChange={(e) => onDesignationChange(e.target.value)}
                placeholder="Tester, or type your own"
                className={`${appInput} mt-1`}
              />
            </div>
            <div>
              <label htmlFor={ids.perm} className={label}>
                Permission
              </label>
              <select
                id={ids.perm}
                value={permission}
                aria-describedby={suggestion ? ids.hint : undefined}
                onChange={(e) => {
                  setPermission(e.target.value as Permission);
                  setPermissionTouched(true);
                  setSuggestion(null);
                }}
                className={`${appInput} mt-1`}
              >
                <option value="developer">Can edit</option>
                <option value="viewer">Read only</option>
              </select>
              {suggestion ? (
                <p id={ids.hint} className="app-muted mt-1 text-xs">
                  {`Suggested for ${suggestion.label}: ${permissionLabel(suggestion.role)}. You can change it.`}
                </p>
              ) : null}
            </div>
          </div>
          {formError ? (
            <p
              id={ids.formError}
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
            >
              {formError.message}
            </p>
          ) : null}
          <button
            type="submit"
            aria-disabled={busy === "add" || undefined}
            className={appBtnPrimary}
          >
            {busy === "add" ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            Add person
          </button>
        </form>
      ) : (
        <p className="app-muted text-sm">
          Only the owner can add or remove people or change designations.
        </p>
      )}

      <AlertDialog
        open={removing !== null}
        onOpenChange={(open) => (open ? undefined : setRemoving(null))}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {removing ? `Remove ${memberName(removing)}?` : "Remove person?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              They will lose access to this project, its chat and its files straight away.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className={appBtnGhost}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = removing;
                setRemoving(null);
                if (target) {
                  void run(
                    target.userId,
                    async () => void (await removeProjectMember(projectId, target.userId)),
                    "Could not remove that person.",
                    `Removed ${memberName(target)}.`,
                  ).then((ok) => {
                    // The row (and the button that opened the dialog) is gone: park focus on the heading.
                    if (ok) setFocusReq((prev) => ({ target: "heading", n: (prev?.n ?? 0) + 1 }));
                  });
                }
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
