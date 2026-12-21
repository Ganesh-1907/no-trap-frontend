import { cleanup, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderAt } from "./helpers";

const me = {
  id: "u1",
  email: "me@example.test",
  firstName: "Me",
  lastName: "Tester",
  roles: ["provider", "client"],
  isProvider: true,
  isClient: true,
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  localStorage.clear();
});

const projectsLinks = () =>
  [
    within(screen.getByRole("navigation", { name: "Main" })),
    within(screen.getByRole("navigation", { name: "Mobile Navigation" })),
  ].map((nav) => nav.queryByRole("link", { name: "Projects" }));

describe("header navigation", () => {
  it("hides the Projects link (desktop and phone bars) when signed out, keeps Home", async () => {
    await renderAt("/faq");
    // Wait until the session has been read (signed-out visitors get Sign in / Sign up).
    await screen.findByRole("link", { name: "Sign in" });
    expect(projectsLinks()).toEqual([null, null]);
    expect(
      within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Home" }),
    ).toBeInTheDocument();
  });

  it("shows the Projects link in both bars when signed in", async () => {
    localStorage.setItem("notrap_user", JSON.stringify(me));
    localStorage.setItem("notrap_access", "a");
    await renderAt("/faq");
    await screen.findByRole("button", { name: "Open profile menu" });
    const links = projectsLinks();
    expect(links[0]).toHaveAttribute("href", "/projects");
    expect(links[1]).toHaveAttribute("href", "/projects");
  });
});
