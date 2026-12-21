import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Agreement } from "@/lib/agreements";
import { ChatTab } from "@/components/chat-tab";
import { mockApi } from "./helpers";

// The tab reads the project from the layout context; the context itself is not under test here.
let currentProject: Agreement;
vi.mock("@/components/project-shell", () => ({ useProject: () => ({ project: currentProject }) }));

const ME = "u-me";
const PID = "NT0000042";

const project = (over: Partial<Agreement> = {}): Agreement => ({
  id: PID,
  title: "Website rebuild",
  status: "Waiting for client",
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
  myRole: "owner",
  ...over,
});

/* ───────────── fake WebSocket: the real lib/chat client runs against it ───────────── */

class FakeSocket {
  static OPEN = 1;
  static instances: FakeSocket[] = [];
  readyState = 1;
  sent: Record<string, unknown>[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(public url: string) {
    FakeSocket.instances.push(this);
  }
  send(data: string) {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close() {
    this.closed = true;
    this.readyState = 3;
  }
}

const frame = (ws: FakeSocket, body: unknown) =>
  act(() => {
    ws.onmessage?.({ data: JSON.stringify(body) });
  });

/** Wait for the client to create its socket, then complete the open + ready handshake. */
async function connectSocket(): Promise<FakeSocket> {
  await waitFor(() => expect(FakeSocket.instances.length).toBeGreaterThan(0));
  const ws = FakeSocket.instances[0]!;
  act(() => ws.onopen?.());
  frame(ws, { type: "ready" });
  await screen.findByText("Live");
  return ws;
}

/* ───────────── fixtures ───────────── */

const tm = (userId: string, firstName: string, lastName = "") => ({
  userId,
  firstName,
  lastName,
  email: `${userId}@example.test`,
});

const groupThread = {
  id: "g1",
  agreementId: PID,
  kind: "group",
  title: null,
  members: [tm(ME, "Me", "Owner"), tm("u-dev", "Dana", "Dev"), tm("u-test", "Tom", "Tester")],
  lastMessage: "Standup at ten",
  lastMessageAt: "2026-12-19T09:00:00.000Z",
  unreadCount: 0,
};

const directDana = {
  id: "d1",
  agreementId: PID,
  kind: "direct",
  title: null,
  members: [tm(ME, "Me", "Owner"), tm("u-dev", "Dana", "Dev")],
  lastMessage: "Can you review the PR?",
  lastMessageAt: "2026-12-19T09:30:00.000Z",
  unreadCount: 3,
};

const member = (
  userId: string,
  firstName: string,
  lastName: string,
  role: string,
  designation: string,
) => ({
  user_id: userId,
  email: `${userId}@example.test`,
  first_name: firstName,
  last_name: lastName,
  role,
  designation,
  status: "active",
  can_view_financials: false,
});

const members = [
  member(ME, "Me", "Owner", "owner", "Owner"),
  member("u-dev", "Dana", "Dev", "developer", "Designer"),
  member("u-test", "Tom", "Tester", "viewer", "Tester"),
  member("u-client", "Cleo", "Client", "client", "Client"),
];

const msg = (id: string, senderId: string, body: string, at: string, threadId = "g1") => ({
  id,
  agreementId: PID,
  threadId,
  senderId,
  body,
  createdAt: at,
});

const jwt = () => `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.s`;

type Setup = {
  threads?: unknown[];
  history?: Record<string, { messages: unknown[]; hasMore?: boolean }>;
  extra?: Parameters<typeof mockApi>[0];
};

function setup({ threads = [groupThread], history = {}, extra = {} }: Setup = {}) {
  const routes: Parameters<typeof mockApi>[0] = {
    [`GET /chat/${PID}/threads`]: { body: { threads } },
    [`GET /agreements/${PID}/members`]: { body: { members } },
    ...extra,
  };
  for (const [id, h] of Object.entries(history)) {
    routes[`GET /chat/threads/${id}/messages?limit=50`] = {
      body: { messages: h.messages, hasMore: h.hasMore ?? false },
    };
  }
  for (const id of ["g1", "d1", "d2"])
    routes[`POST /chat/threads/${id}/read`] = { body: { ok: true } };
  if (!history["g1"])
    routes["GET /chat/threads/g1/messages?limit=50"] = { body: { messages: [], hasMore: false } };
  return mockApi(routes);
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("notrap_access", jwt());
  localStorage.setItem(
    "notrap_user",
    JSON.stringify({
      id: ME,
      email: "me@example.test",
      firstName: "Me",
      lastName: "Owner",
      roles: ["provider"],
      isProvider: true,
      isClient: false,
    }),
  );
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  currentProject = project();
});

const realMatchMedia = window.matchMedia;
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  window.matchMedia = realMatchMedia;
});

/** Pretend the viewport is narrower than 768px. */
const useNarrowScreen = () => {
  window.matchMedia = ((query: string) => ({
    matches: query.includes("max-width"),
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
};

const composer = () => screen.getByLabelText("Message") as HTMLTextAreaElement;
const log = () => screen.getByRole("log");
const sentMessages = (ws: FakeSocket) => ws.sent.filter((f) => f["type"] === "message");

describe("ChatTab: group thread", () => {
  it("has one h2 heading, loads the team chat history into a live log and sends over the socket", async () => {
    setup({
      history: {
        g1: { messages: [msg("m1", "u-dev", "Hello team", "2026-12-19T09:00:00.000Z")] },
      },
    });
    render(<ChatTab />);

    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 2 })).toBeInTheDocument();
    expect(
      await within(await screen.findByRole("log")).findByText("Hello team"),
    ).toBeInTheDocument();
    expect(log()).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("button", { name: /team chat/i })).toHaveAttribute(
      "aria-current",
      "true",
    );

    const ws = await connectSocket();
    expect(screen.getByRole("button", { name: /send message/i })).toBeDisabled();
    fireEvent.change(composer(), { target: { value: "Ship it" } });
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    await waitFor(() =>
      expect(sentMessages(ws)).toEqual([{ type: "message", threadId: "g1", body: "Ship it" }]),
    );
    // optimistic: visible before the server echoes it
    expect(within(log()).getByText("Ship it")).toBeInTheDocument();
    expect(composer().value).toBe("");
  });

  it("shows the sender name and the time of each message and aligns my messages apart from others", async () => {
    setup({
      history: {
        g1: {
          messages: [
            msg("m1", "u-dev", "From Dana", "2026-12-19T09:00:00.000Z"),
            msg("m2", ME, "From me", "2026-12-19T09:01:00.000Z"),
          ],
        },
      },
    });
    render(<ChatTab />);
    const theirs = (await within(await screen.findByRole("log")).findByText("From Dana")).closest(
      "[data-mine]",
    );
    const mine = within(log()).getByText("From me").closest("[data-mine]");
    expect(theirs).toHaveAttribute("data-mine", "false");
    expect(mine).toHaveAttribute("data-mine", "true");
    expect(within(theirs as HTMLElement).getByText("Dana Dev")).toBeInTheDocument();
    expect(within(mine as HTMLElement).getByText("You")).toBeInTheDocument();
    expect(within(theirs as HTMLElement).getByText(/\d{1,2}:\d{2}/)).toBeInTheDocument();
  });

  it("offers older messages when the API has more and asks for them with `before`", async () => {
    const { calls } = setup({
      history: {
        g1: { messages: [msg("m2", "u-dev", "Newer", "2026-12-19T09:00:00.000Z")], hasMore: true },
      },
      extra: {
        "GET /chat/threads/g1/messages?limit=50&before=2026-12-19T09%3A00%3A00.000Z": {
          body: {
            messages: [msg("m1", "u-dev", "Older one", "2026-12-18T09:00:00.000Z")],
            hasMore: false,
          },
        },
      },
    });
    render(<ChatTab />);
    // Generous timeout: under a full-suite run the first render can take longer than findBy's default second.
    fireEvent.click(await screen.findByRole("button", { name: /load older/i }, { timeout: 4000 }));
    expect(await within(log()).findByText("Older one")).toBeInTheDocument();
    expect(calls.some((c) => c.key.includes("before="))).toBe(true);
    expect(screen.queryByRole("button", { name: /load older/i })).toBeNull();
  });
});

describe("ChatTab: people", () => {
  it("lists the team chat first, then every other active member with designation, unread count and last message", async () => {
    setup({ threads: [groupThread, directDana] });
    render(<ChatTab />);

    const list = await screen.findByRole("navigation", { name: /conversations/i });
    const rows = await within(list).findAllByRole("button");
    expect(rows[0]).toHaveAccessibleName(/team chat/i);
    expect(within(list).getByText("Designer")).toBeInTheDocument();
    expect(within(list).getByText("Tester")).toBeInTheDocument();
    expect(within(list).getByText("Client")).toBeInTheDocument();
    expect(within(list).getByText("Can you review the PR?")).toBeInTheDocument();
    expect(within(list).getByText("3 unread")).toBeInTheDocument();
    // me is not offered as someone to talk to
    expect(within(list).queryByText("Me Owner")).toBeNull();
    expect(within(list).getByText("Dana Dev")).toBeInTheDocument();
    expect(within(list).getByText("Tom Tester")).toBeInTheDocument();
    expect(within(list).getByText("Cleo Client")).toBeInTheDocument();
  });

  it("opens an existing direct chat without creating one", async () => {
    const { calls } = setup({
      threads: [groupThread, directDana],
      history: {
        d1: { messages: [msg("d-1", "u-dev", "Direct hello", "2026-12-19T09:30:00.000Z", "d1")] },
      },
    });
    render(<ChatTab />);
    fireEvent.click(await screen.findByRole("button", { name: /dana dev/i }));
    // the open conversation is replaced on a switch, so look the log up again on every attempt
    await waitFor(() => expect(within(log()).getByText("Direct hello")).toBeInTheDocument());
    expect(calls.some((c) => c.key === `POST /chat/${PID}/threads`)).toBe(false);
    expect(screen.getByRole("button", { name: /dana dev/i })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("starts a direct chat with a member who has none: ensure-direct is called, then the thread loads", async () => {
    const { calls } = setup({
      history: {
        d2: { messages: [msg("d-1", "u-test", "Hi Me", "2026-12-19T09:40:00.000Z", "d2")] },
      },
      extra: {
        [`POST /chat/${PID}/threads`]: {
          status: 201,
          body: {
            thread: {
              ...directDana,
              id: "d2",
              members: [tm(ME, "Me", "Owner"), tm("u-test", "Tom", "Tester")],
              lastMessage: null,
              unreadCount: 0,
            },
          },
        },
      },
    });
    render(<ChatTab />);
    fireEvent.click(await screen.findByRole("button", { name: /tom tester/i }));

    // the open conversation is replaced on a switch, so look the log up again on every attempt
    await waitFor(() => expect(within(log()).getByText("Hi Me")).toBeInTheDocument());
    const create = calls.find((c) => c.key === `POST /chat/${PID}/threads`);
    expect(create?.body).toEqual({ kind: "direct", userId: "u-test" });
    expect(calls.some((c) => c.key === "GET /chat/threads/d2/messages?limit=50")).toBe(true);
  });

  it("shows the server's refusal inline when a direct chat with the client is not allowed yet", async () => {
    currentProject = project({ status: "Draft" });
    setup({
      extra: {
        [`POST /chat/${PID}/threads`]: {
          status: 400,
          body: {
            error: {
              code: "bad_request",
              message: "You can't start a direct chat with the client until the agreement is sent",
            },
          },
        },
      },
    });
    render(<ChatTab />);
    fireEvent.click(await screen.findByRole("button", { name: /cleo client/i }));
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/until the agreement is sent/i);
    // the member is still listed and the team chat stays open
    expect(screen.getByRole("button", { name: /cleo client/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /team chat/i })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });
});

describe("ChatTab: draft stage notice", () => {
  const NOTICE = /the client will not see messages from before the agreement is sent/i;

  it.each(["owner", "developer"] as const)(
    "is shown to the %s while the agreement is a draft",
    async (role) => {
      currentProject = project({ status: "Draft", myRole: role });
      setup();
      render(<ChatTab />);
      expect(await screen.findByText(NOTICE)).toBeInTheDocument();
      expect(screen.getByText(/^Team chat — /)).toBeInTheDocument();
    },
  );

  it("is not shown once the agreement has been sent", async () => {
    setup();
    render(<ChatTab />);
    await screen.findByRole("log");
    expect(screen.queryByText(NOTICE)).toBeNull();
  });

  it("is never shown to the client", async () => {
    currentProject = project({ status: "Draft", myRole: "client" });
    setup();
    render(<ChatTab />);
    await screen.findByRole("log");
    expect(screen.queryByText(NOTICE)).toBeNull();
  });
});

describe("ChatTab: messages", () => {
  it("renders message text as plain text, never as HTML", async () => {
    const evil = '<img src=x onerror="window.__pwned=1"><b>bold</b>\nsecond line';
    setup({
      history: { g1: { messages: [msg("m1", "u-dev", evil, "2026-12-19T09:00:00.000Z")] } },
    });
    render(<ChatTab />);
    const body = await within(await screen.findByRole("log")).findByText(/second line/);
    expect(log().querySelector("img")).toBeNull();
    expect(log().querySelector("b")).toBeNull();
    expect(body.textContent).toBe(evil);
    expect(body.className).toContain("whitespace-pre-wrap");
  });

  it("sends on Enter and keeps the draft on Shift+Enter", async () => {
    setup();
    render(<ChatTab />);
    const ws = await connectSocket();

    fireEvent.change(composer(), { target: { value: "line one" } });
    fireEvent.keyDown(composer(), { key: "Enter", shiftKey: true });
    expect(sentMessages(ws)).toHaveLength(0);
    expect(composer().value).toBe("line one");

    fireEvent.keyDown(composer(), { key: "Enter" });
    await waitFor(() => expect(sentMessages(ws)).toHaveLength(1));
    expect(sentMessages(ws)[0]).toMatchObject({ threadId: "g1", body: "line one" });
  });

  it("does not send an empty or whitespace-only message", async () => {
    setup();
    render(<ChatTab />);
    const ws = await connectSocket();
    fireEvent.change(composer(), { target: { value: "   " } });
    fireEvent.keyDown(composer(), { key: "Enter" });
    expect(screen.getByRole("button", { name: /send message/i })).toBeDisabled();
    expect(sentMessages(ws)).toHaveLength(0);
  });

  it("marks a message that could not be sent as failed and retries it", async () => {
    setup();
    render(<ChatTab />);
    // the socket exists but the handshake has not finished, so the send is refused
    await waitFor(() => expect(FakeSocket.instances.length).toBeGreaterThan(0));
    const ws = FakeSocket.instances[0]!;

    fireEvent.change(composer(), { target: { value: "Please retry me" } });
    fireEvent.click(screen.getByRole("button", { name: /send message/i }));

    expect(await within(log()).findByText(/failed to send/i)).toBeInTheDocument();
    expect(within(log()).getByText("Please retry me")).toBeInTheDocument();
    expect(sentMessages(ws)).toHaveLength(0);

    act(() => ws.onopen?.());
    frame(ws, { type: "ready" });
    await screen.findByText("Live");
    fireEvent.click(within(log()).getByRole("button", { name: /retry/i }));

    await waitFor(() =>
      expect(sentMessages(ws)).toEqual([
        { type: "message", threadId: "g1", body: "Please retry me" },
      ]),
    );
    await waitFor(() => expect(within(log()).queryByText(/failed to send/i)).toBeNull());
    expect(within(log()).getAllByText("Please retry me")).toHaveLength(1);
  });

  it("replaces my optimistic message with the server's copy instead of showing it twice", async () => {
    setup();
    render(<ChatTab />);
    const ws = await connectSocket();
    fireEvent.change(composer(), { target: { value: "Once only" } });
    fireEvent.keyDown(composer(), { key: "Enter" });
    await waitFor(() => expect(sentMessages(ws)).toHaveLength(1));

    frame(ws, {
      type: "message",
      message: msg("srv-1", ME, "Once only", "2026-12-19T10:00:00.000Z"),
    });
    await waitFor(() => expect(within(log()).getAllByText("Once only")).toHaveLength(1));
    expect(within(log()).queryByText(/sending/i)).toBeNull();
  });
});

describe("ChatTab: realtime", () => {
  it("appends a message pushed over the socket for the open thread and ignores other threads", async () => {
    setup();
    render(<ChatTab />);
    const ws = await connectSocket();

    frame(ws, {
      type: "message",
      message: msg("live-1", "u-dev", "Pushed live", "2026-12-19T10:00:00.000Z"),
    });
    expect(await within(log()).findByText("Pushed live")).toBeInTheDocument();

    frame(ws, {
      type: "message",
      message: msg("live-2", "u-dev", "Other thread", "2026-12-19T10:01:00.000Z", "d1"),
    });
    expect(within(log()).queryByText("Other thread")).toBeNull();
  });

  it("closes the socket when the tab unmounts and does not react to late frames", async () => {
    setup();
    const { unmount } = render(<ChatTab />);
    const ws = await connectSocket();
    unmount();
    // the shared client closes the socket on the next tick, so a thread switch does not reconnect
    await waitFor(() => expect(ws.closed).toBe(true));
    // a late frame after unmount must not blow up or warn
    frame(ws, {
      type: "message",
      message: msg("late", "u-dev", "Too late", "2026-12-19T10:02:00.000Z"),
    });
    expect(screen.queryByText("Too late")).toBeNull();
  });
});

describe("ChatTab: switching conversations", () => {
  it("does not carry an unsent draft, optimistic messages or the old thread's messages into the next conversation", async () => {
    setup({
      threads: [groupThread, directDana],
      history: {
        g1: { messages: [msg("m1", "u-dev", "Group only", "2026-12-19T09:00:00.000Z")] },
        d1: { messages: [msg("d-1", "u-dev", "Direct only", "2026-12-19T09:30:00.000Z", "d1")] },
      },
    });
    render(<ChatTab />);
    const ws = await connectSocket();
    await within(log()).findByText("Group only");

    // one message already sent in the group (still waiting for its echo), one still being typed
    fireEvent.change(composer(), { target: { value: "Sent in group" } });
    fireEvent.keyDown(composer(), { key: "Enter" });
    await waitFor(() => expect(sentMessages(ws)).toHaveLength(1));
    fireEvent.change(composer(), { target: { value: "For the team only" } });

    fireEvent.click(screen.getByRole("button", { name: /dana dev/i }));
    // immediately after the switch (same commit): nothing from the group thread is on screen
    expect(composer().value).toBe("");
    expect(within(log()).queryByText("Group only")).toBeNull();
    expect(within(log()).queryByText("Sent in group")).toBeNull();
    expect(await within(log()).findByText("Direct only")).toBeInTheDocument();

    fireEvent.keyDown(composer(), { key: "Enter" });
    expect(sentMessages(ws).filter((f) => f["threadId"] === "d1")).toHaveLength(0);
    expect(sentMessages(ws).some((f) => f["body"] === "For the team only")).toBe(false);
  });

  it("keeps the same socket when the user changes conversation", async () => {
    setup({ threads: [groupThread, directDana] });
    render(<ChatTab />);
    const ws = await connectSocket();
    fireEvent.click(screen.getByRole("button", { name: /dana dev/i }));
    await within(log()).findByText(/no messages yet/i);
    await new Promise((r) => setTimeout(r, 20));
    expect(ws.closed).toBe(false);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it("moves focus to the composer when a conversation is chosen", async () => {
    setup({ threads: [groupThread, directDana] });
    render(<ChatTab />);
    await connectSocket();
    fireEvent.click(screen.getByRole("button", { name: /dana dev/i }));
    await waitFor(() => expect(composer()).toHaveFocus());
  });
});

describe("ChatTab: narrow screens", () => {
  it("shows only the list first and does not open (or mark as read) a conversation until one is chosen", async () => {
    useNarrowScreen();
    const { calls } = setup({ threads: [groupThread, directDana] });
    render(<ChatTab />);
    await screen.findByRole("navigation", { name: /conversations/i });
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole("log")).toBeNull();
    expect(
      calls.some(
        (c) => c.key.startsWith("GET /chat/threads/") || c.key.startsWith("POST /chat/threads/"),
      ),
    ).toBe(false);
    expect(FakeSocket.instances).toHaveLength(0);
  });

  it("opens the chosen conversation with focus on its title, and Back returns to the list with focus on that row", async () => {
    useNarrowScreen();
    const { calls } = setup({
      threads: [groupThread, directDana],
      history: {
        d1: { messages: [msg("d-1", "u-dev", "Direct hello", "2026-12-19T09:30:00.000Z", "d1")] },
      },
    });
    render(<ChatTab />);
    const row = await screen.findByRole("button", { name: /dana dev/i });
    fireEvent.click(row);

    expect(
      await within(await screen.findByRole("log")).findByText("Direct hello"),
    ).toBeInTheDocument();
    expect(calls.some((c) => c.key === "POST /chat/threads/d1/read")).toBe(true);
    expect(calls.some((c) => c.key === "POST /chat/threads/g1/read")).toBe(false);
    await waitFor(() => expect(document.activeElement?.textContent).toBe("Dana Dev"));
    expect(document.activeElement?.tagName).toBe("P");

    fireEvent.click(screen.getByRole("button", { name: /back to conversations/i }));
    await waitFor(() => expect(screen.queryByRole("log")).toBeNull());
    await waitFor(() => expect(screen.getByRole("button", { name: /dana dev/i })).toHaveFocus());
  });
});

describe("ChatTab: messages the server rejects or never confirms", () => {
  async function sendOne(text: string) {
    const ws = await connectSocket();
    fireEvent.change(composer(), { target: { value: text } });
    fireEvent.keyDown(composer(), { key: "Enter" });
    await waitFor(() => expect(sentMessages(ws)).toHaveLength(1));
    return ws;
  }

  it("turns a sent message into a failed one with Retry when the server answers with an error for the thread", async () => {
    setup();
    render(<ChatTab />);
    const ws = await sendOne("Too fast");
    expect(await within(log()).findByText(/sending/i)).toBeInTheDocument();

    frame(ws, { type: "error", code: "rate_limited", message: "Slow down", threadId: "g1" });
    expect(await within(log()).findByText(/failed to send/i)).toBeInTheDocument();
    fireEvent.click(within(log()).getByRole("button", { name: /retry/i }));
    await waitFor(() => expect(sentMessages(ws)).toHaveLength(2));
    expect(sentMessages(ws)[1]).toMatchObject({ threadId: "g1", body: "Too fast" });
    expect(within(log()).getAllByText("Too fast")).toHaveLength(1);
  });

  it("does not fail a pending message because loading older messages failed", async () => {
    setup({
      history: {
        g1: { messages: [msg("m2", "u-dev", "Newer", "2026-12-19T09:00:00.000Z")], hasMore: true },
      },
      extra: {
        "GET /chat/threads/g1/messages?limit=50&before=2026-12-19T09%3A00%3A00.000Z": {
          status: 500,
          body: { error: { code: "boom", message: "History is down" } },
        },
      },
    });
    render(<ChatTab />);
    const ws = await connectSocket();
    await within(log()).findByText("Newer");
    fireEvent.change(composer(), { target: { value: "Still in flight" } });
    fireEvent.keyDown(composer(), { key: "Enter" });
    await waitFor(() => expect(sentMessages(ws)).toHaveLength(1));
    expect(await within(log()).findByText(/sending/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /load older/i }));
    expect(await screen.findByText("History is down")).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 50));
    // The error is about history, not about the message that is still waiting for its echo.
    expect(within(log()).queryByText(/failed to send/i)).toBeNull();
    expect(within(log()).getByText(/sending/i)).toBeInTheDocument();
  });

  it("drops a failed bubble when the original turns out to have been stored (no duplicate)", async () => {
    setup();
    render(<ChatTab />);
    const ws = await sendOne("Stored after all");
    frame(ws, {
      type: "error",
      code: "server_error",
      message: "Something went wrong",
      threadId: "g1",
    });
    await within(log()).findByText(/failed to send/i);

    frame(ws, {
      type: "message",
      message: msg("srv-9", ME, "Stored after all", "2026-12-19T10:00:00.000Z"),
    });
    await waitFor(() => expect(within(log()).queryByText(/failed to send/i)).toBeNull());
    expect(within(log()).getAllByText("Stored after all")).toHaveLength(1);
  });

  it("marks a message failed when no echo arrives within 15 seconds", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    setup();
    render(<ChatTab />);
    await sendOne("Into the void");
    expect(within(log()).queryByText(/failed to send/i)).toBeNull();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(14_000);
    });
    expect(within(log()).queryByText(/failed to send/i)).toBeNull();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(within(log()).getByText(/failed to send/i)).toBeInTheDocument();
    expect(within(log()).getByRole("button", { name: /retry/i })).toBeInTheDocument();
  });
});
