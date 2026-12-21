import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, Send } from "lucide-react";
import { MAX_MESSAGE_LENGTH, useThreadChat, type ChatMessage, type ChatStatus } from "@/lib/chat";

// One open conversation inside the project chat tab: message log, optimistic sending, composer.
// Live updates come from the shared websocket client in `lib/chat.ts` through `useThreadChat`.

const STATUS_LABEL: Record<ChatStatus, { text: string; dot: string }> = {
  open: { text: "Live", dot: "bg-success" },
  connecting: { text: "Connecting…", dot: "bg-warning" },
  offline: { text: "Offline", dot: "bg-muted-foreground" },
};

const dayLabel = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
const timeLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

/** A message I have typed that the server has not echoed back yet (or that failed to send). */
type Pending = {
  localId: string;
  threadId: string;
  body: string;
  /** "sent" = handed to the socket, waiting for the server's copy to show up in the history. */
  status: "sending" | "sent" | "failed";
  /** When the status last changed (ms); a message nobody confirms within `CONFIRM_TIMEOUT_MS` is marked failed. */
  since: number;
  /** How many of my messages with this exact text existed when it was queued; one more means the echo arrived. */
  baseline: number;
  createdAt: string;
};

/** How long to wait for the server's copy of a message before offering a retry. */
const CONFIRM_TIMEOUT_MS = 15_000;

let localCounter = 0;

export function ProjectChatConversation({
  threadId,
  title,
  subtitle,
  meId,
  nameFor,
  onActivity,
  onBack,
  focusSignal,
  narrow,
}: {
  threadId: string;
  title: string;
  subtitle?: string | undefined;
  meId: string;
  /** Display name for a sender id. */
  nameFor: (userId: string) => string;
  /** Called when the open thread loaded or changed, so the conversation list can refresh its previews and unread counts. */
  onActivity: () => void;
  /** Narrow screens: go back to the conversation list. */
  onBack: () => void;
  /** Bumped each time the user picks a conversation: move focus into it (title on narrow screens, else the composer). */
  focusSignal: number;
  narrow: boolean;
}) {
  const { messages, connection, loading, hasMore, error, sendFailures, send, loadOlder } =
    useThreadChat(threadId, true);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const pendingRef = useRef<Pending[]>([]);
  pendingRef.current = pending;
  const mounted = useRef(true);
  const list = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLParagraphElement>(null);
  const stickToBottom = useRef(true);
  const lastSeen = useRef<string | undefined>(undefined);
  const messagesRef = useRef<ChatMessage[]>([]);
  messagesRef.current = messages;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const ownCount = useCallback(
    (body: string, from: ChatMessage[] = messagesRef.current) =>
      from.filter((m) => m.senderId === meId && m.body === body).length,
    [meId],
  );

  // Drop optimistic messages once the server's copy is in the history.
  useEffect(() => {
    setPending((prev) => {
      const next = prev.filter((p) => !(ownCount(p.body, messages) > p.baseline));
      return next.length === prev.length ? prev : next;
    });
  }, [messages, ownCount]);

  // The server refused (or lost) a message the socket had accepted: offer a retry instead of waiting forever.
  // Only error frames about a send count: a failed history load must not fail a message that is still on its way.
  useEffect(() => {
    if (sendFailures === 0) return;
    setPending((prev) =>
      prev.some((p) => p.status !== "failed")
        ? prev.map((p) =>
            p.status === "failed" ? p : { ...p, status: "failed", since: Date.now() },
          )
        : prev,
    );
  }, [sendFailures]);

  // ...and if nothing at all comes back, give up after a while.
  useEffect(() => {
    const timers = pending
      .filter((p) => p.status !== "failed")
      .map((p) =>
        setTimeout(
          () =>
            setPending((prev) =>
              prev.map((q) =>
                q.localId === p.localId && q.status !== "failed"
                  ? { ...q, status: "failed", since: Date.now() }
                  : q,
              ),
            ),
          Math.max(0, CONFIRM_TIMEOUT_MS - (Date.now() - p.since)),
        ),
      );
    return () => timers.forEach(clearTimeout);
  }, [pending]);

  const shown = pending.filter((p) => !(ownCount(p.body, messages) > p.baseline));

  // Previews and unread counts in the list follow what happens in the open thread.
  const lastId = messages[messages.length - 1]?.id;
  useEffect(() => {
    if (!loading) onActivity();
  }, [loading, lastId, threadId, onActivity]);

  useEffect(() => {
    stickToBottom.current = true;
    lastSeen.current = undefined;
  }, [threadId]);

  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const tail = shown[shown.length - 1]?.localId ?? lastId;
    if (!tail || tail === lastSeen.current) return;
    lastSeen.current = tail;
    const lastMine = shown.length > 0 || messages[messages.length - 1]?.senderId === meId;
    if (stickToBottom.current || lastMine) el.scrollTop = el.scrollHeight;
  }, [messages, shown, lastId, meId]);

  const onScroll = () => {
    const el = list.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  };

  const dispatch = useCallback(
    async (body: string, existing?: Pending) => {
      const base =
        existing?.baseline ??
        ownCount(body) + pendingRef.current.filter((p) => p.body === body).length;
      const item: Pending = existing
        ? { ...existing, status: "sending", baseline: base, since: Date.now() }
        : {
            localId: `local-${(localCounter += 1)}`,
            threadId,
            body,
            status: "sending",
            since: Date.now(),
            baseline: base,
            createdAt: new Date().toISOString(),
          };
      setPending((prev) =>
        existing ? prev.map((p) => (p.localId === item.localId ? item : p)) : [...prev, item],
      );
      stickToBottom.current = true;
      setSending(true);
      try {
        await send(body);
        if (mounted.current)
          setPending((prev) =>
            prev.map((p) =>
              p.localId === item.localId && p.status === "sending"
                ? { ...p, status: "sent", since: Date.now() }
                : p,
            ),
          );
      } catch {
        // the hook already surfaced the reason; the bubble shows the failure and offers a retry
        if (mounted.current)
          setPending((prev) =>
            prev.map((p) =>
              p.localId === item.localId ? { ...p, status: "failed", since: Date.now() } : p,
            ),
          );
      } finally {
        if (mounted.current) setSending(false);
      }
    },
    [ownCount, send, threadId],
  );

  const text = draft.trim();
  const canSend = !sending && text.length > 0 && text.length <= MAX_MESSAGE_LENGTH;

  function submit() {
    if (!canSend) return;
    setDraft("");
    void dispatch(text);
  }

  useEffect(() => {
    if (focusSignal > 0) (narrow ? titleRef.current : composerRef.current)?.focus();
    // only when the user picks a conversation, not when the layout changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusSignal]);

  const st = STATUS_LABEL[connection];
  const inputId = `project-chat-input-${threadId}`;

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-app-line px-3 py-2">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to conversations"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-app-line text-app-muted hover:text-app-ink md:hidden"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <p
            ref={titleRef}
            tabIndex={-1}
            className="truncate text-sm font-semibold text-app-ink outline-none"
          >
            {title}
          </p>
          {subtitle && <p className="truncate text-xs text-app-muted">{subtitle}</p>}
        </div>
        <span
          className="flex shrink-0 items-center gap-1.5 font-mono text-[11px] text-app-muted"
          role="status"
        >
          <span className={`h-2 w-2 rounded-full ${st.dot}`} aria-hidden />
          {st.text}
        </span>
      </div>

      <div
        ref={list}
        onScroll={onScroll}
        role="log"
        aria-live="polite"
        aria-label="Chat messages"
        className="min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-3"
      >
        {loading ? (
          <p className="flex items-center justify-center gap-2 py-10 text-sm text-app-muted">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading messages…
          </p>
        ) : (
          <>
            {hasMore && (
              <button
                type="button"
                onClick={() => void loadOlder()}
                className="mx-auto mb-2 block min-h-6 rounded-full border border-app-line px-3 py-1 text-xs font-semibold text-app-muted hover:text-app-ink"
              >
                Load older messages
              </button>
            )}
            {messages.length === 0 && shown.length === 0 && (
              <p className="py-10 text-center text-sm text-app-muted">
                No messages yet. Say hello.
              </p>
            )}
            {messages.map((m, i) => (
              <Bubble
                key={m.id}
                mine={m.senderId === meId}
                sender={m.senderId === meId ? "You" : nameFor(m.senderId)}
                body={m.body}
                at={m.createdAt}
                newDay={i === 0 || dayLabel(messages[i - 1]!.createdAt) !== dayLabel(m.createdAt)}
              />
            ))}
            {shown.map((p) => (
              <Bubble
                key={p.localId}
                mine
                sender="You"
                body={p.body}
                at={p.createdAt}
                newDay={false}
                state={p.status === "failed" ? "failed" : "sending"}
                onRetry={() => void dispatch(p.body, p)}
              />
            ))}
          </>
        )}
      </div>

      {error && (
        <p
          role="alert"
          className="border-t border-destructive/20 bg-destructive/10 px-4 py-2 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      )}

      <form
        className="flex items-end gap-2 border-t border-app-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="sr-only" htmlFor={inputId}>
          Message
        </label>
        <textarea
          ref={composerRef}
          id={inputId}
          value={draft}
          rows={2}
          maxLength={MAX_MESSAGE_LENGTH}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Write a message… (Enter to send, Shift+Enter for a new line)"
          className="min-h-[2.75rem] flex-1 resize-none rounded-lg border border-app-line bg-app-surface px-3 py-2 text-sm text-app-ink placeholder:text-app-muted"
        />
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-app-accent text-white transition hover:opacity-90 disabled:opacity-40"
        >
          {sending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Send className="h-4 w-4" aria-hidden />
          )}
        </button>
      </form>
      {draft.length > MAX_MESSAGE_LENGTH - 200 && (
        <p className="px-4 pb-2 text-right font-mono text-[10px] text-app-muted">
          {draft.length}/{MAX_MESSAGE_LENGTH}
        </p>
      )}
    </div>
  );
}

function Bubble({
  mine,
  sender,
  body,
  at,
  newDay,
  state,
  onRetry,
}: {
  mine: boolean;
  sender: string;
  body: string;
  at: string;
  newDay: boolean;
  state?: "sending" | "failed";
  onRetry?: () => void;
}) {
  return (
    <>
      {newDay && (
        <p className="py-2 text-center font-mono text-[10px] uppercase tracking-wide text-app-muted">
          {dayLabel(at)}
        </p>
      )}
      <div
        data-mine={mine ? "true" : "false"}
        className={`flex ${mine ? "justify-end" : "justify-start"}`}
      >
        <div
          className={`max-w-[85%] rounded-2xl px-3 py-1.5 text-sm ${
            mine
              ? "rounded-br-sm bg-app-accent-soft text-app-ink"
              : "rounded-bl-sm bg-app-canvas text-app-ink"
          } ${state === "sending" ? "opacity-70" : ""} ${state === "failed" ? "border border-destructive" : ""}`}
        >
          <p className="text-xs font-semibold text-app-muted">{sender}</p>
          {/* React text node + CSS line breaks: message text can never become markup. */}
          <p className="whitespace-pre-wrap break-words">{body}</p>
          <p className="mt-0.5 flex items-center justify-end gap-2 text-right text-[11px] text-app-muted">
            {state === "failed" ? (
              <>
                <span className="font-medium text-destructive">Failed to send</span>
                <button
                  type="button"
                  onClick={onRetry}
                  className="min-h-6 min-w-6 rounded px-1 font-semibold text-app-accent-ink underline"
                >
                  Retry
                </button>
              </>
            ) : state === "sending" ? (
              <span>Sending…</span>
            ) : (
              <time dateTime={at}>{timeLabel(at)}</time>
            )}
          </p>
        </div>
      </div>
    </>
  );
}
