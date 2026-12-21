import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { renderAt } from "./helpers";

const me = {
  id: "u1",
  email: "new@example.test",
  firstName: "New",
  lastName: "Person",
  roles: ["provider", "client"],
  isProvider: true,
  isClient: true,
};

const signIn = () => {
  localStorage.setItem("notrap_consent", "declined");
  localStorage.setItem("notrap_access", "tok");
  localStorage.setItem("notrap_user", JSON.stringify(me));
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("First-run product tour", () => {
  it("opens once for a new account, walks every step and remembers it was seen", async () => {
    signIn();
    localStorage.setItem("notrap_tour_pending:new@example.test", "1");
    await renderAt("/faq");

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /start on your projects page/i }),
    ).toBeInTheDocument();

    for (let i = 0; i < 8; i += 1) {
      fireEvent.click(screen.getByRole("button", { name: /^next$/i }));
    }
    expect(screen.getByRole("heading", { name: /you're ready/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /start using notrap/i }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(localStorage.getItem("notrap_tour_seen:new@example.test")).toBe("1");
    expect(localStorage.getItem("notrap_tour_pending:new@example.test")).toBeNull();
  });

  it("does not interrupt an existing account, but can be replayed on demand", async () => {
    signIn();
    await renderAt("/faq");
    await screen.findByRole("button", { name: "Open profile menu" });
    expect(screen.queryByRole("dialog")).toBeNull();

    window.dispatchEvent(new Event("notrap:start-tour"));
    expect(
      await screen.findByRole("heading", { name: /start on your projects page/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/step 1 of 9/i)).toBeInTheDocument();
  });

  it("shows where to add a developer, how editing works, and where change requests live", async () => {
    signIn();
    localStorage.setItem("notrap_tour_pending:new@example.test", "1");
    await renderAt("/faq");
    await screen.findByRole("dialog");

    // Steps 1-5 lead to the Team step.
    for (let i = 0; i < 5; i += 1) {
      fireEvent.click(screen.getByRole("button", { name: /^next$/i }));
    }
    expect(
      screen.getByRole("heading", { name: /add developers after the project exists/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/you cannot add a developer from the projects list/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Add member$/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^next$/i }));
    expect(
      screen.getByRole("heading", { name: /edit until the client signs off/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/if the client rejects items/i)).toBeInTheDocument();
    expect(
      screen.getByText(/once the client approves, the edit button disappears/i),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^next$/i }));
    expect(
      screen.getByRole("heading", { name: /after approval, raise a change request/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/this is the only way to change an approved project/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/^New change request$/i)).toBeInTheDocument();
  });

  it("does not reopen after the tour was already seen", async () => {
    signIn();
    localStorage.setItem("notrap_tour_seen:new@example.test", "1");
    localStorage.setItem("notrap_tour_pending:new@example.test", "1");
    await renderAt("/faq");
    await screen.findByRole("button", { name: "Open profile menu" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(localStorage.getItem("notrap_tour_pending:new@example.test")).toBeNull();
  });
});
