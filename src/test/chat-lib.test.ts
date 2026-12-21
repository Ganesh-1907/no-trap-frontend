import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockApi } from "./helpers";

// The shared websocket client in lib/chat.ts, driven through useThreadChat with a fake WebSocket.

class FakeSocket {
  static OPEN = 1;
  static instances: FakeSocket[] = [];
  readyState = 1;
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  constructor(public url: string) {
    FakeSocket.instances.push(this);
  }
  send() {}
  close() {
    this.closed = true;
    this.readyState = 3;
  }
}

const jwt = () => `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }))}.s`;

async function load() {
  vi.resetModules(); // the client keeps its connection in module state
  return import("@/lib/chat");
}

const ready = (ws: FakeSocket) =>
  act(() => {
    ws.onopen?.();
    ws.onmessage?.({ data: JSON.stringify({ type: "ready" }) });
  });

async function nextSocket(n: number): Promise<FakeSocket> {
  await waitFor(() => expect(FakeSocket.instances.length).toBeGreaterThanOrEqual(n));
  return FakeSocket.instances[n - 1]!;
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("notrap_access", jwt());
  FakeSocket.instances = [];
  vi.stubGlobal("WebSocket", FakeSocket);
  mockApi({
    "GET /chat/threads/a/messages?limit=50": { body: { messages: [], hasMore: false } },
    "GET /chat/threads/b/messages?limit=50": { body: { messages: [], hasMore: false } },
    "POST /chat/threads/a/read": { body: { ok: true } },
    "POST /chat/threads/b/read": { body: { ok: true } },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("shared chat socket", () => {
  it("stays open when the listening thread changes, and closes only once nobody is listening", async () => {
    const { useThreadChat } = await load();
    const { result, rerender, unmount } = renderHook(({ id }) => useThreadChat(id, true), {
      initialProps: { id: "a" },
    });
    const ws = await nextSocket(1);
    ready(ws);
    await waitFor(() => expect(result.current.connection).toBe("open"));

    vi.useFakeTimers();
    rerender({ id: "b" }); // cleanup releases and the new effect acquires in the same commit
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(ws.closed).toBe(false);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(result.current.connection).toBe("open");

    unmount();
    expect(ws.closed).toBe(false); // closed on the next tick, not synchronously
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(ws.closed).toBe(true);
  });

  it("ignores a late close of a socket that has already been replaced", async () => {
    const { useThreadChat } = await load();
    const first = renderHook(() => useThreadChat("a", true));
    const old = await nextSocket(1);
    ready(old);
    await waitFor(() => expect(first.result.current.connection).toBe("open"));
    first.unmount();
    await waitFor(() => expect(old.closed).toBe(true));

    const second = renderHook(() => useThreadChat("b", true));
    const fresh = await nextSocket(2);
    ready(fresh);
    await waitFor(() => expect(second.result.current.connection).toBe("open"));

    act(() => old.onclose?.()); // the browser reports the old close late
    expect(second.result.current.connection).toBe("open");
    second.unmount();
  });
});
