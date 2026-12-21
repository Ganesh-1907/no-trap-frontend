import { useCallback, useEffect, useRef, useState } from "react";
import { api, API_BASE, freshAccessToken } from "./api";

// Project chat: thread list over REST, live messages over one shared WebSocket (see no-trap-server/src/ws/chat.gateway.ts).

export const MAX_MESSAGE_LENGTH = 2000;

export type ChatMessage = {
  id: string;
  agreementId: string;
  threadId: string;
  senderId: string;
  body: string;
  /** UTC ISO timestamp; sorts correctly as a plain string. */
  createdAt: string;
};

export type ChatThreadMember = {
  userId: string;
  firstName: string | null;
  lastName: string | null;
  email: string;
};

export type ChatThread = {
  id: string;
  agreementId: string;
  kind: "group" | "direct";
  title: string | null;
  members: ChatThreadMember[];
  lastMessage: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
};

export type ChatStatus = "connecting" | "open" | "offline";
type ChatError = {
  code: string;
  message: string;
  threadId?: string | undefined;
  agreementId?: string | undefined;
};
type ServerFrame =
  { type: "ready" } | { type: "message"; message: ChatMessage } | ({ type: "error" } & ChatError);

/* ───────────── one shared connection, however many components are listening ───────────── */

let socket: WebSocket | null = null;
let connecting = false;
let authedToken: string | null = null;
let status: ChatStatus = "offline";
let everOpened = false;
let users = 0;
let attempt = 0;
let retryTimer: ReturnType<typeof setTimeout> | undefined;

const messageListeners = new Set<(m: ChatMessage) => void>();
const errorListeners = new Set<(e: ChatError) => void>();
const statusListeners = new Set<(s: ChatStatus, reconnected: boolean) => void>();

function setStatus(next: ChatStatus, reconnected = false) {
  status = next;
  statusListeners.forEach((l) => l(next, reconnected));
}

function wsUrl(): string {
  const u = new URL(API_BASE, window.location.origin);
  u.protocol = u.protocol === "https:" ? "wss:" : "ws:";
  u.pathname = "/ws";
  u.search = "";
  return u.toString();
}

function scheduleRetry() {
  if (users === 0) return;
  clearTimeout(retryTimer);
  const delay = Math.min(1000 * 2 ** attempt, 15_000);
  attempt += 1;
  retryTimer = setTimeout(() => void connect(), delay);
}

async function connect() {
  if (socket || connecting || users === 0) return;
  connecting = true;
  setStatus("connecting");
  try {
    const token = await freshAccessToken();
    if (users === 0 || !token) return setStatus("offline"); // everyone left, or signed out
    const ws = new WebSocket(wsUrl());
    socket = ws;
    authedToken = token;
    ws.onopen = () => ws.send(JSON.stringify({ type: "auth", token }));
    ws.onmessage = (ev) => {
      let frame: ServerFrame;
      try {
        frame = JSON.parse(String(ev.data)) as ServerFrame;
      } catch {
        return;
      }
      if (frame.type === "ready") {
        attempt = 0;
        const reconnected = everOpened;
        everOpened = true;
        if (status !== "open") setStatus("open", reconnected);
      } else if (frame.type === "message") {
        messageListeners.forEach((l) => l(frame.message));
      } else if (frame.type === "error") {
        errorListeners.forEach((l) => l(frame));
      }
    };
    ws.onclose = () => {
      // A socket that was already replaced or released closes late: it must not touch the current connection's state.
      if (socket !== ws) return;
      socket = null;
      authedToken = null;
      if (users > 0) {
        setStatus("connecting");
        scheduleRetry();
      }
    };
  } finally {
    connecting = false;
  }
}

const onOnline = () => {
  attempt = 0;
  void connect();
};

function shutDownIfUnused() {
  if (users !== 0) return;
  window.removeEventListener("online", onOnline);
  clearTimeout(retryTimer);
  const ws = socket;
  socket = null;
  authedToken = null;
  ws?.close();
  setStatus("offline");
}

/** Start using the shared connection; call the returned function when done. */
function acquire(): () => void {
  users += 1;
  if (users === 1) {
    window.addEventListener("online", onOnline);
    void connect();
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    users -= 1;
    // Changing thread releases and re-acquires in one commit: wait a tick so that does not close and reopen the socket.
    if (users === 0) setTimeout(shutDownIfUnused, 0);
  };
}

function subscribe<T>(set: Set<T>, fn: T): () => void {
  set.add(fn);
  return () => void set.delete(fn);
}

async function sendChatMessage(threadId: string, body: string): Promise<void> {
  const ws = socket;
  if (!ws || ws.readyState !== WebSocket.OPEN || status !== "open") {
    throw new Error("Not connected yet. Reconnecting…");
  }
  // Access tokens are short-lived: hand the server a fresh one before it expires on the open socket.
  const token = await freshAccessToken();
  if (!token) throw new Error("Please sign in again");
  if (socket !== ws || ws.readyState !== WebSocket.OPEN)
    throw new Error("Connection lost. Reconnecting…");
  if (token !== authedToken) {
    ws.send(JSON.stringify({ type: "auth", token }));
    authedToken = token;
  }
  ws.send(JSON.stringify({ type: "message", threadId, body }));
}

/* ───────────── thread list ───────────── */

export function useChatThreads(agreementId: string, enabled: boolean) {
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setThreads([]);
      setLoading(false);
      return;
    }
    try {
      const res = await api<{ threads: ChatThread[] }>(
        `/chat/${encodeURIComponent(agreementId)}/threads`,
      );
      setThreads(res.threads);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load chat threads");
    } finally {
      setLoading(false);
    }
  }, [agreementId, enabled]);

  useEffect(() => {
    setLoading(enabled);
    void refresh();
  }, [refresh, enabled]);

  const createDirect = useCallback(
    async (userId: string): Promise<ChatThread> => {
      const { thread } = await api<{ thread: ChatThread }>(
        `/chat/${encodeURIComponent(agreementId)}/threads`,
        { method: "POST", body: JSON.stringify({ kind: "direct", userId }) },
      );
      setThreads((prev) => {
        if (prev.some((t) => t.id === thread.id)) return prev;
        const group = prev.find((t) => t.kind === "group");
        const rest = prev.filter((t) => t.kind !== "group");
        return group ? [group, thread, ...rest] : [thread, ...rest];
      });
      return thread;
    },
    [agreementId],
  );

  return { threads, loading, error, refresh, createDirect };
}

/* ───────────── one thread ───────────── */

const historyPath = (threadId: string, before?: string) =>
  `/chat/threads/${encodeURIComponent(threadId)}/messages?limit=50${
    before ? `&before=${encodeURIComponent(before)}` : ""
  }`;

type History = { messages: ChatMessage[]; hasMore: boolean };

export function markThreadRead(threadId: string): void {
  void api(`/chat/threads/${encodeURIComponent(threadId)}/read`, {
    method: "POST",
    body: "{}",
  }).catch(() => undefined);
}

export function useThreadChat(threadId: string | null, enabled: boolean) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [connection, setConnection] = useState<ChatStatus>("offline");
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Bumped for each error frame the server sends back about a message we sent. `error` alone cannot tell those apart
  // from a failed history load, so a pending message is only failed from this counter.
  const [sendFailures, setSendFailures] = useState(0);
  const oldest = useRef<string | undefined>(undefined);

  const merge = useCallback((incoming: ChatMessage[]) => {
    setMessages((prev) => {
      const byId = new Map(prev.map((m) => [m.id, m]));
      incoming.forEach((m) => byId.set(m.id, m));
      const all = [...byId.values()].sort(
        (a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id),
      );
      oldest.current = all[0]?.createdAt;
      return all;
    });
  }, []);

  useEffect(() => {
    if (!enabled || !threadId) {
      setMessages([]);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setMessages([]);
    setError(null);
    setLoading(true);

    const load = async (initial: boolean) => {
      try {
        const res = await api<History>(historyPath(threadId));
        if (cancelled) return;
        merge(res.messages);
        if (initial) setHasMore(res.hasMore);
        markThreadRead(threadId);
      } catch (e) {
        if (!cancelled && initial)
          setError(e instanceof Error ? e.message : "Could not load the chat");
      } finally {
        if (!cancelled && initial) setLoading(false);
      }
    };

    const release = acquire();
    setConnection(status);
    const offMessage = subscribe(messageListeners, (m: ChatMessage) => {
      if (m.threadId === threadId) {
        merge([m]);
        markThreadRead(threadId);
      }
    });
    const offError = subscribe(errorListeners, (e: ChatError) => {
      if (!e.threadId || e.threadId === threadId) {
        setError(e.message);
        setSendFailures((n) => n + 1); // sending is the only thing the client asks of the socket
      }
    });
    const offStatus = subscribe(statusListeners, (s: ChatStatus, reconnected: boolean) => {
      setConnection(s);
      if (s === "open" && reconnected) void load(false); // catch up on anything missed while offline
    });
    void load(true);

    return () => {
      cancelled = true;
      offMessage();
      offError();
      offStatus();
      release();
    };
  }, [threadId, enabled, merge]);

  const send = useCallback(
    async (body: string) => {
      if (!threadId) throw new Error("Choose a conversation first");
      setError(null);
      try {
        await sendChatMessage(threadId, body);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not send your message");
        throw e;
      }
    },
    [threadId],
  );

  const loadOlder = useCallback(async () => {
    if (!threadId || !oldest.current) return;
    try {
      const res = await api<History>(historyPath(threadId, oldest.current));
      merge(res.messages);
      setHasMore(res.hasMore);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load earlier messages");
    }
  }, [threadId, merge]);

  return { messages, connection, loading, hasMore, error, sendFailures, send, loadOlder };
}
