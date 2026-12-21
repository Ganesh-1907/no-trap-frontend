import { QueryClient } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, isRedirect, rootRouteId } from "@tanstack/react-router";
import { beforeEach, describe, expect, it } from "vitest";

import { homeFor } from "@/components/auth-menu";
import { routeTree } from "@/routeTree.gen";

const newRouter = (path = "/") =>
  createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient: new QueryClient() },
  });

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it.each([
    ["/projects", "/projects/"],
    ["/projects/new", "/projects/new"],
    ["/projects/NT0000001", "/projects/$id/"],
    ["/projects/NT0000001/team", "/projects/$id/team"],
    ["/projects/NT0000001/scope", "/projects/$id/scope"],
    ["/projects/NT0000001/documents", "/projects/$id/documents"],
    ["/projects/NT0000001/chat", "/projects/$id/chat"],
    ["/projects/NT0000001/agreement", "/projects/$id/agreement"],
  ])("has a page for %s", (path, routeId) => {
    const matches = newRouter().matchRoutes(path);
    expect(matches.at(-1)?.routeId).toBe(routeId);
  });

  it.each(["/provider", "/client"])("sends the old %s dashboard to /projects", async (path) => {
    const router = newRouter(path);
    await router.load();
    expect(router.state.location.pathname).toBe("/projects");
  });

  it.each([
    ["/agreements/NT0000001/view", "/projects/NT0000001/agreement"],
    ["/agreement/NT0000001", "/projects/NT0000001/agreement"],
    ["/agreements/add", "/projects/new"],
    ["/provider/new", "/projects/new"],
  ])("sends the old %s address to %s", async (from, to) => {
    const router = newRouter(from);
    await router.load();
    expect(router.state.location.pathname).toBe(to);
  });

  // A redirect that pushes would leave the old address in the history, so Back would bounce straight forward again.
  // The initial load treats both the same, so read the redirect each old route throws.
  it.each([
    ["/agreements/$id/view", "/projects/$id/agreement", { id: "NT0000001" }],
    ["/agreement/$id", "/projects/$id/agreement", { id: "NT0000001" }],
    ["/agreements/add", "/projects/new", {}],
    ["/provider_/new", "/projects/new", {}],
    ["/provider", "/projects", {}],
    ["/client", "/projects", {}],
  ])("%s redirects with replace: true to %s", (routeId, to, params) => {
    type BeforeLoadRoute = {
      options: {
        beforeLoad: (opts: {
          params: Record<string, string>;
          search: Record<string, never>;
        }) => void;
      };
    };
    const route = (newRouter().routesById as unknown as Record<string, BeforeLoadRoute>)[routeId];
    let thrown: unknown;
    try {
      route!.options.beforeLoad({ params, search: {} });
    } catch (e) {
      thrown = e;
    }
    expect(isRedirect(thrown)).toBe(true);
    expect((thrown as { options?: unknown }).options).toMatchObject({ to, replace: true });
  });

  it("sends the old new-agreement links to the project wizard", async () => {
    for (const from of ["/agreements/add?client=u-42", "/provider/new?client=u-42"]) {
      const router = newRouter(from);
      await router.load();
      expect(router.state.location.pathname).toBe("/projects/new");
    }
  });

  it.each(["/agreements/NT0000001/edit", "/client/providers"])(
    "does not redirect %s: it stays reachable",
    async (path) => {
      const router = newRouter(path);
      expect(router.matchRoutes(path).at(-1)?.routeId).not.toBe(rootRouteId);
      await router.load();
      expect(router.state.location.pathname).toBe(path);
    },
  );
});

describe("homeFor", () => {
  beforeEach(() => localStorage.clear());

  it("is /projects for everyone, whatever they used last or which roles they hold", () => {
    expect(homeFor()).toBe("/projects");
    localStorage.setItem("notrap_last_side", "client");
    expect(homeFor()).toBe("/projects");
    localStorage.setItem("notrap_last_side", "provider");
    expect(
      homeFor({
        id: "u",
        email: "a@b.c",
        firstName: "A",
        lastName: "B",
        roles: ["client"],
        isProvider: false,
        isClient: true,
      }),
    ).toBe("/projects");
  });
});
