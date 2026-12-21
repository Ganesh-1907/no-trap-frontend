import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, MessageCircle, Users } from "lucide-react";
import { useProject } from "@/components/project-shell";
import { ProjectChatConversation } from "@/components/project-chat-conversation";
import { listProjectMembers, useSessionUser, type ProjectMember } from "@/lib/agreements";
import { useChatThreads, type ChatThread } from "@/lib/chat";

const REFRESH_MS = 20_000;

const personName = (m: { firstName?: string | null; lastName?: string | null; email: string }) =>
  [m.firstName, m.lastName].filter(Boolean).join(" ") || m.email;

const unreadLabel = (n: number) => (n > 99 ? "99+" : String(n));

/** Is the viewport narrower than 768px? null until measured (server render and first client render), so SSR is safe. */
function useNarrowScreen(): boolean | null {
  const [narrow, setNarrow] = useState<boolean | null>(null);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      setNarrow(false);
      return;
    }
    const query = window.matchMedia("(max-width: 767px)");
    setNarrow(query.matches);
    const onChange = (e: { matches: boolean }) => setNarrow(e.matches);
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, []);
  return narrow;
}

/** Chat inside a project: the whole team in one group thread, plus one-to-one chats with each member. */
export function ChatTab() {
  const { project } = useProject();
  const { user, ready } = useSessionUser();
  const meId = user?.id ?? "";
  const {
    threads: listed,
    loading,
    error: threadsError,
    refresh,
    createDirect,
  } = useChatThreads(project.id, !!user);
  // A list refresh that was already in flight when a direct chat was created can come back without it; keep what I opened.
  const [opened, setOpened] = useState<ChatThread[]>([]);
  const threads = useMemo(
    () => [...listed, ...opened.filter((o) => !listed.some((t) => t.id === o.id))],
    [listed, opened],
  );

  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [directError, setDirectError] = useState<string | null>(null);
  // Narrow screens show the list or the conversation, not both.
  const [view, setView] = useState<"list" | "chat">("list");
  const narrow = useNarrowScreen();
  const [focusSignal, setFocusSignal] = useState(0);
  const nav = useRef<HTMLElement>(null);
  const focusListOnReturn = useRef(false);
  const mounted = useRef(true);

  // Back on a narrow screen: put focus on the conversation that was open, not on <body>.
  useEffect(() => {
    if (view !== "list" || !focusListOnReturn.current) return;
    focusListOnReturn.current = false;
    const target =
      nav.current?.querySelector<HTMLElement>('[aria-current="true"]') ??
      nav.current?.querySelector<HTMLElement>("button");
    target?.focus();
  }, [view]);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    void listProjectMembers(project.id)
      .then((rows) => {
        if (!cancelled) setMembers(rows.filter((m) => m.status === "active"));
      })
      .catch((e: unknown) => {
        if (!cancelled) setMemberError(e instanceof Error ? e.message : "Could not load the team");
      });
    return () => {
      cancelled = true;
    };
  }, [project.id, user]);

  // Keep previews and unread counts of the other conversations fresh while the tab is on screen.
  useEffect(() => {
    if (!user) return;
    const id = setInterval(() => {
      if (document.visibilityState !== "hidden") void refresh();
    }, REFRESH_MS);
    return () => clearInterval(id);
  }, [user, refresh]);

  const group = threads.find((t) => t.kind === "group") ?? null;
  // On a wide screen the team chat opens by default; on a narrow one nothing opens (or is marked read) until the user picks it.
  const activeId =
    selectedId && threads.some((t) => t.id === selectedId)
      ? selectedId
      : narrow
        ? null
        : (group?.id ?? threads[0]?.id ?? null);
  const active = threads.find((t) => t.id === activeId) ?? null;

  const people = useMemo(() => {
    const directWith = (userId: string): ChatThread | undefined =>
      threads.find((t) => t.kind === "direct" && t.members.some((tm) => tm.userId === userId));
    return members
      .filter((m) => m.userId !== meId)
      .map((m) => ({ member: m, thread: directWith(m.userId) }))
      .sort(
        (a, b) =>
          (b.thread?.lastMessageAt ?? "").localeCompare(a.thread?.lastMessageAt ?? "") ||
          personName(a.member).localeCompare(personName(b.member)),
      );
  }, [members, threads, meId]);

  const names = useMemo(() => {
    const map = new Map<string, string>();
    threads.forEach((t) => t.members.forEach((tm) => map.set(tm.userId, personName(tm))));
    members.forEach((m) => map.set(m.userId, personName(m)));
    return map;
  }, [threads, members]);
  const nameFor = useCallback((userId: string) => names.get(userId) ?? "Former member", [names]);

  const activePerson =
    active?.kind === "direct" ? people.find((p) => p.thread?.id === active.id)?.member : undefined;
  const title =
    active?.kind === "direct"
      ? activePerson
        ? personName(activePerson)
        : nameFor(active.members.find((m) => m.userId !== meId)?.userId ?? "")
      : "Team chat";
  const subtitle =
    active?.kind === "direct"
      ? activePerson?.designation
      : active
        ? `${active.members.length} member${active.members.length === 1 ? "" : "s"}`
        : undefined;

  function select(id: string) {
    setSelectedId(id);
    setDirectError(null);
    setView("chat");
    setFocusSignal((n) => n + 1);
  }

  async function openPerson(member: ProjectMember, existing: ChatThread | undefined) {
    if (existing) return select(existing.id);
    if (opening) return;
    setOpening(member.userId);
    setDirectError(null);
    try {
      const thread = await createDirect(member.userId);
      if (mounted.current) {
        setOpened((prev) => (prev.some((t) => t.id === thread.id) ? prev : [...prev, thread]));
        select(thread.id);
      }
    } catch (e) {
      if (mounted.current)
        setDirectError(
          e instanceof Error && e.message
            ? e.message
            : `Could not start a chat with ${personName(member)}`,
        );
    } finally {
      if (mounted.current) setOpening(null);
    }
  }

  // While the agreement is a draft, everything said here is internal; the client is never shown it.
  const showDraftNotice = project.status === "Draft" && project.myRole !== "client";

  const rowClass = (isActive: boolean) =>
    `flex min-h-10 w-full items-start gap-2 px-3 py-2 text-left text-sm transition ${
      isActive ? "bg-app-accent-soft text-app-ink" : "text-app-ink hover:bg-app-canvas"
    }`;

  return (
    <section aria-labelledby="chat-tab-heading" className="space-y-3">
      <h2 id="chat-tab-heading" className="app-h2 font-display">
        Chat
      </h2>

      {showDraftNotice && (
        <p className="app-text-sm app-muted rounded-md border border-app-line bg-app-canvas px-3 py-2">
          Team chat — the client will not see messages from before the agreement is sent
        </p>
      )}

      {!ready || (user && loading) ? (
        <p className="app-muted flex items-center gap-2 text-sm">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading chat…
        </p>
      ) : !user ? (
        <p className="app-muted text-sm">Sign in to use the project chat.</p>
      ) : (
        <div className="app-card flex h-[34rem] max-h-[80vh] overflow-hidden !p-0">
          <nav
            ref={nav}
            aria-label="Conversations"
            className={`${view === "list" ? "flex" : "hidden"} min-h-0 w-full shrink-0 flex-col border-app-line md:flex md:w-72 md:border-r`}
          >
            <ul className="min-h-0 flex-1 divide-y divide-app-line overflow-y-auto">
              {group && (
                <li>
                  <button
                    type="button"
                    onClick={() => select(group.id)}
                    aria-current={activeId === group.id ? "true" : undefined}
                    className={rowClass(activeId === group.id)}
                  >
                    <Users className="mt-0.5 h-4 w-4 shrink-0 text-app-muted" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-medium">Team chat</span>
                        <UnreadBadge count={activeId === group.id ? 0 : group.unreadCount} />
                      </span>
                      <span className="block truncate text-xs text-app-muted">
                        Everyone on the project
                      </span>
                      {group.lastMessage && (
                        <span className="block truncate text-xs text-app-muted">
                          {group.lastMessage}
                        </span>
                      )}
                    </span>
                  </button>
                </li>
              )}
              {people.map(({ member, thread }) => {
                const isActive = !!thread && thread.id === activeId;
                return (
                  <li key={member.userId}>
                    <button
                      type="button"
                      onClick={() => void openPerson(member, thread)}
                      aria-current={isActive ? "true" : undefined}
                      aria-busy={opening === member.userId || undefined}
                      className={rowClass(isActive)}
                    >
                      <MessageCircle
                        className="mt-0.5 h-4 w-4 shrink-0 text-app-muted"
                        aria-hidden
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center justify-between gap-2">
                          <span className="truncate font-medium">{personName(member)}</span>
                          <UnreadBadge count={isActive ? 0 : (thread?.unreadCount ?? 0)} />
                        </span>
                        <span className="block truncate text-xs text-app-muted">
                          {member.designation ||
                            (member.role === "client" ? "Client" : member.role)}
                        </span>
                        {thread?.lastMessage && (
                          <span className="block truncate text-xs text-app-muted">
                            {thread.lastMessage}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {(directError || threadsError || memberError) && (
              <p
                role="alert"
                className="border-t border-app-line px-3 py-2 text-xs font-medium text-destructive"
              >
                {directError || threadsError || memberError}
              </p>
            )}
          </nav>

          <div className={`${view === "chat" ? "flex" : "hidden"} min-h-0 min-w-0 flex-1 md:flex`}>
            {/* Narrow: only mounted while open (a mounted conversation loads the thread and marks it read). */}
            {active && narrow !== null && (!narrow || view === "chat") ? (
              <ProjectChatConversation
                key={active.id}
                focusSignal={focusSignal}
                narrow={!!narrow}
                threadId={active.id}
                title={title}
                subtitle={subtitle}
                meId={meId}
                nameFor={nameFor}
                onActivity={refresh}
                onBack={() => {
                  focusListOnReturn.current = true;
                  setView("list");
                }}
              />
            ) : narrow || !active ? (
              <p className="app-muted m-auto px-4 text-center text-sm">
                Choose a conversation to start chatting.
              </p>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}

function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="shrink-0 rounded-full bg-app-accent px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
      <span className="sr-only">{count} unread</span>
      <span aria-hidden>{unreadLabel(count)}</span>
    </span>
  );
}
