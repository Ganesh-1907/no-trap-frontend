import { QueryClient } from "@tanstack/react-query";
import { RouterProvider, createMemoryHistory, createRouter } from "@tanstack/react-router";
import { render } from "@testing-library/react";
import { vi } from "vitest";
import { routeTree } from "@/routeTree.gen";

/** Mount the real app (real route tree, real components) at a URL. */
export async function renderAt(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient: new QueryClient() },
  });
  await router.load();
  render(<RouterProvider router={router} />);
  return router;
}

type Reply = { status?: number; body: unknown };

/** Stub fetch: `routes` maps "METHOD /path" to a reply (or a function that computes one). */
export function mockApi(routes: Record<string, Reply | ((body: any) => Reply)>) {
  const calls: { key: string; body: any }[] = [];
  const fn = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input).replace(/^https?:\/\/[^/]+\/api/, "");
    const key = `${(init?.method ?? "GET").toUpperCase()} ${url}`;
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ key, body });
    const r = routes[key];
    if (!r) return new Response(JSON.stringify({ error: { code: "not_mocked", message: `unmocked ${key}` } }), { status: 500 });
    const reply = typeof r === "function" ? r(body) : r;
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200, headers: { "Content-Type": "application/json" } });
  });
  vi.stubGlobal("fetch", fn);
  return { calls, fn };
}
