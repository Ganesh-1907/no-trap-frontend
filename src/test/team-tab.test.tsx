import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Agreement, ProjectMember } from "@/lib/agreements";

const api = vi.hoisted(() => ({
  listProjectMembers: vi.fn(),
  addProjectMember: vi.fn(),
  updateProjectMember: vi.fn(),
  removeProjectMember: vi.fn(),
}));
vi.mock("@/lib/agreements", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/agreements")>()),
  ...api,
}));
const lookupUser = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  lookupUser,
}));

const refresh = vi.fn(async () => {});
let currentProject: Agreement;
vi.mock("@/components/project-shell", () => ({
  useProject: () => ({ project: currentProject, refresh, canViewFinancials: false }),
}));

import { TeamTab } from "@/components/team-tab";

const project = (over: Partial<Agreement> = {}): Agreement =>
  ({
    id: "NT0000042",
    title: "Website rebuild",
    status: "Draft",
    items: [],
    createdAt: 0,
    myRole: "owner",
    myDesignation: "Owner",
    ...over,
  }) as Agreement;

const member = (over: Partial<ProjectMember> = {}): ProjectMember => ({
  userId: "u-dev",
  email: "dev@example.test",
  firstName: "Dana",
  lastName: "Dev",
  role: "developer",
  designation: "Developer",
  status: "active",
  accountStatus: "active",
  canViewFinancials: false,
  ...over,
});

const owner = member({
  userId: "u-own",
  email: "own@example.test",
  firstName: "Olly",
  lastName: "Owner",
  role: "owner",
  designation: "Owner",
});
const client = member({
  userId: "u-cli",
  email: "cli@example.test",
  firstName: "Cleo",
  lastName: "Client",
  role: "client",
  designation: "Client",
});

beforeEach(() => {
  currentProject = project();
  Object.values(api).forEach((f) => f.mockReset());
  refresh.mockClear();
  api.listProjectMembers.mockResolvedValue([owner, client, member()]);
  api.addProjectMember.mockResolvedValue({
    member: {},
    created: true,
    emailed: true,
    message: "Added.",
  });
  api.updateProjectMember.mockResolvedValue({});
  api.removeProjectMember.mockResolvedValue({});
  lookupUser.mockReset();
  lookupUser.mockResolvedValue(null);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function renderTab() {
  render(<TeamTab />);
  await screen.findByText("dev@example.test");
}

describe("TeamTab list", () => {
  it("shows one h2, every member with designation chip and permission label", async () => {
    await renderTab();
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    const dana = screen.getByText("dev@example.test").closest("li")!;
    expect(within(dana).getByText("Dana Dev")).toBeInTheDocument();
    expect(
      within(dana).getByText("Developer", { selector: "[data-designation]" }),
    ).toBeInTheDocument();
    expect(
      within(dana).getByText("Can edit", { selector: "[data-permission]" }),
    ).toBeInTheDocument();
    const olly = screen.getByText("own@example.test").closest("li")!;
    expect(within(olly).getByText("Owner", { selector: "[data-permission]" })).toBeInTheDocument();
    const cleo = screen.getByText("cli@example.test").closest("li")!;
    expect(within(cleo).getByText("Client", { selector: "[data-permission]" })).toBeInTheDocument();
  });

  it("shows Read only for viewers", async () => {
    api.listProjectMembers.mockResolvedValue([
      owner,
      member({ role: "viewer", designation: "Tester" }),
    ]);
    await renderTab();
    const li = screen.getByText("dev@example.test").closest("li")!;
    expect(
      within(li).getByText("Read only", { selector: "[data-permission]" }),
    ).toBeInTheDocument();
    expect(within(li).getByText("Tester")).toBeInTheDocument();
  });

  it("renders a hostile designation and name as plain text", async () => {
    api.listProjectMembers.mockResolvedValue([
      owner,
      member({
        designation: "<script>x</script>",
        firstName: "<img src=x onerror=alert(1)>",
        lastName: "",
      }),
    ]);
    const { container } = render(<TeamTab />);
    expect(await screen.findByText("<script>x</script>")).toBeInTheDocument();
    expect(screen.getByText("<img src=x onerror=alert(1)>")).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("shows an error when the team cannot be loaded", async () => {
    api.listProjectMembers.mockRejectedValue(new Error("Boom"));
    render(<TeamTab />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Boom");
  });
});

describe("TeamTab as a non-owner", () => {
  it("is read-only: no add form, no edit, role, or remove controls", async () => {
    currentProject = project({ myRole: "developer", myDesignation: "Developer" });
    await renderTab();
    expect(screen.queryByRole("heading", { name: "Add person" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /remove/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /edit designation/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.getByText(/only the owner/i)).toBeInTheDocument();
  });
});

describe("TeamTab as the owner: add person", () => {
  it("offers the add form with datalist suggestions and free text", async () => {
    await renderTab();
    expect(screen.getByRole("heading", { name: "Add person" })).toBeInTheDocument();
    const designation = screen.getByLabelText("Designation") as HTMLInputElement;
    const list = document.getElementById(designation.getAttribute("list")!)!;
    const options = Array.from(list.querySelectorAll("option")).map((o) => o.getAttribute("value"));
    expect(options).toEqual([
      "Owner",
      "Developer",
      "Incharge manager",
      "Tester",
      "Designer",
      "QA",
      "Viewer",
    ]);
    fireEvent.change(designation, { target: { value: "Stakeholder liaison" } });
    expect(designation.value).toBe("Stakeholder liaison");
  });

  it("suggests the permission for a preset designation, switches the select and says so", async () => {
    await renderTab();
    const designation = screen.getByLabelText("Designation");
    const permission = screen.getByLabelText("Permission") as HTMLSelectElement;
    expect(permission.value).toBe("developer");
    expect(screen.queryByText(/Suggested for/)).not.toBeInTheDocument();
    fireEvent.change(designation, { target: { value: "Tester" } });
    expect(permission.value).toBe("viewer");
    expect(within(permission).getByRole("option", { name: "Read only" })).toBeInTheDocument();
    const hint = screen.getByText("Suggested for Tester: Read only. You can change it.");
    expect(permission.getAttribute("aria-describedby")).toContain(hint.id);
    fireEvent.change(designation, { target: { value: "Designer" } });
    expect(permission.value).toBe("developer");
    expect(screen.getByText("Suggested for Designer: Can edit. You can change it.")).toBeVisible();
  });

  it("matches presets ignoring case and spaces, and names the preset in the hint", async () => {
    await renderTab();
    const permission = screen.getByLabelText("Permission") as HTMLSelectElement;
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "  tester " } });
    expect(permission.value).toBe("viewer");
    expect(screen.getByText("Suggested for Tester: Read only. You can change it.")).toBeVisible();
  });

  it("leaves the permission alone for free text and drops the hint", async () => {
    await renderTab();
    const designation = screen.getByLabelText("Designation");
    const permission = screen.getByLabelText("Permission") as HTMLSelectElement;
    fireEvent.change(designation, { target: { value: "QA Tester" } });
    expect(permission.value).toBe("developer");
    expect(screen.queryByText(/Suggested for/)).not.toBeInTheDocument();
    fireEvent.change(designation, { target: { value: "Tester" } });
    expect(permission.value).toBe("viewer");
    fireEvent.change(designation, { target: { value: "QA Tester" } });
    expect(permission.value).toBe("viewer");
    expect(screen.queryByText(/Suggested for/)).not.toBeInTheDocument();
    expect(permission.getAttribute("aria-describedby") ?? "").not.toMatch(/\S/);
  });

  it("never overrides a permission the owner chose by hand", async () => {
    await renderTab();
    const designation = screen.getByLabelText("Designation");
    const permission = screen.getByLabelText("Permission") as HTMLSelectElement;
    fireEvent.change(permission, { target: { value: "developer" } });
    fireEvent.change(designation, { target: { value: "Tester" } });
    expect(permission.value).toBe("developer");
    expect(screen.queryByText(/Suggested for/)).not.toBeInTheDocument();
    fireEvent.change(permission, { target: { value: "viewer" } });
    fireEvent.change(designation, { target: { value: "Designer" } });
    expect(permission.value).toBe("viewer");
  });

  it("sends the permission shown in the select when a preset was typed in other letter case", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "q@example.test" } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "tester" } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    await waitFor(() => expect(api.addProjectMember).toHaveBeenCalled());
    expect(api.addProjectMember.mock.calls[0]![1]).toMatchObject({
      designation: "tester",
      role: "viewer",
    });
  });

  it("sends the unchanged permission for free text such as QA Tester", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "q@example.test" } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "QA Tester" } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    await waitFor(() => expect(api.addProjectMember).toHaveBeenCalled());
    expect(api.addProjectMember.mock.calls[0]![1]).toMatchObject({
      designation: "QA Tester",
      role: "developer",
    });
  });

  it("submits email, designation and role to addProjectMember, then reloads", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "  New@Example.test " } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "  Tester " } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    await waitFor(() => expect(api.addProjectMember).toHaveBeenCalledTimes(1));
    expect(api.addProjectMember).toHaveBeenCalledWith("NT0000042", {
      email: "New@Example.test",
      designation: "Tester",
      role: "viewer",
    });
    await waitFor(() => expect(api.listProjectMembers).toHaveBeenCalledTimes(2));
    // Once visible, once in the screen-reader status region.
    expect(await screen.findAllByText(/Invite email sent/)).toHaveLength(2);
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("");
  });

  it("adds a person by email only, with no name fields", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "n@example.test" } });
    expect(screen.queryByLabelText("First name")).toBeNull();
    expect(screen.queryByLabelText("Last name")).toBeNull();
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "Developer" } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    await waitFor(() => expect(api.addProjectMember).toHaveBeenCalled());
    expect(api.addProjectMember.mock.calls[0]![1]).toEqual({
      email: "n@example.test",
      designation: "Developer",
      role: "developer",
    });
  });

  it("blocks an empty designation with a message and no API call", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "n@example.test" } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "   " } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/designation/i);
    expect(api.addProjectMember).not.toHaveBeenCalled();
  });

  it("blocks a designation over 60 characters", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "n@example.test" } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "x".repeat(61) } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/60/);
    expect(api.addProjectMember).not.toHaveBeenCalled();
  });

  it("blocks an invalid email", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "nope" } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/email/i);
    expect(api.addProjectMember).not.toHaveBeenCalled();
  });

  it("shows the server error and keeps the form", async () => {
    api.addProjectMember.mockRejectedValue(new Error("You are already on this project"));
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "me@example.test" } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "Developer" } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("You are already on this project");
    expect((screen.getByLabelText("Email") as HTMLInputElement).value).toBe("me@example.test");
  });
});

describe("TeamTab as the owner: manage people", () => {
  it("changes a permission role through the API", async () => {
    await renderTab();
    const select = screen.getByLabelText("Permission for Dana Dev");
    fireEvent.change(select, { target: { value: "viewer" } });
    await waitFor(() =>
      expect(api.updateProjectMember).toHaveBeenCalledWith("NT0000042", "u-dev", {
        role: "viewer",
      }),
    );
    await waitFor(() => expect(api.listProjectMembers).toHaveBeenCalledTimes(2));
  });

  it("gives the owner and client no role select and no remove button", async () => {
    await renderTab();
    expect(screen.queryByLabelText("Permission for Olly Owner")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Permission for Cleo Client")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove Olly Owner" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove Cleo Client" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Dana Dev" })).toBeInTheDocument();
  });

  it("edits a designation inline and saves it trimmed", async () => {
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Edit designation for Dana Dev" }));
    const input = screen.getByLabelText("Designation for Dana Dev");
    fireEvent.change(input, { target: { value: "  Incharge manager " } });
    fireEvent.click(screen.getByRole("button", { name: "Save designation for Dana Dev" }));
    await waitFor(() =>
      expect(api.updateProjectMember).toHaveBeenCalledWith("NT0000042", "u-dev", {
        designation: "Incharge manager",
      }),
    );
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });

  it("rejects an invalid designation edit without calling the API", async () => {
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Edit designation for Dana Dev" }));
    fireEvent.change(screen.getByLabelText("Designation for Dana Dev"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save designation for Dana Dev" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/designation/i);
    expect(api.updateProjectMember).not.toHaveBeenCalled();
  });

  it("lets the owner edit the designation of the client too", async () => {
    await renderTab();
    expect(
      screen.getByRole("button", { name: "Edit designation for Cleo Client" }),
    ).toBeInTheDocument();
  });

  it("removal needs a confirm; cancel keeps the person", async () => {
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Remove Dana Dev" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(api.removeProjectMember).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(api.removeProjectMember).not.toHaveBeenCalled();
  });

  it("confirming the removal calls the API and reloads", async () => {
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Remove Dana Dev" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(api.removeProjectMember).toHaveBeenCalledWith("NT0000042", "u-dev"));
    await waitFor(() => expect(api.listProjectMembers).toHaveBeenCalledTimes(2));
  });
});

describe("TeamTab pending people", () => {
  const pending = member({
    userId: "u-new",
    email: "new@example.test",
    firstName: "Nia",
    status: "active",
    accountStatus: "invited",
    designation: "Tester",
    role: "viewer",
  });

  it("marks invited people as Pending", async () => {
    api.listProjectMembers.mockResolvedValue([owner, pending]);
    render(<TeamTab />);
    const li = (await screen.findByText("new@example.test")).closest("li")!;
    expect(within(li).getByText("Pending")).toBeInTheDocument();
    // No link is known after a reload (the API only returns it once), so nothing to copy.
    expect(within(li).queryByRole("button", { name: /copy invite link/i })).not.toBeInTheDocument();
  });

  it("offers Copy invite link for a person just added, with Copied feedback for ~2s", async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    api.addProjectMember.mockResolvedValue({
      member: { user_id: "u-new" },
      created: true,
      emailed: true,
      inviteUrl: "https://app.test/invite/abc",
      message: "Added.",
    });
    await renderTab();
    api.listProjectMembers.mockResolvedValue([owner, pending]);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.test" } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "Tester" } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    const li = (await screen.findByText("new@example.test")).closest("li")!;
    expect(within(li).getByText("Pending")).toBeInTheDocument();

    vi.useFakeTimers({ shouldAdvanceTime: true });
    const copy = within(li).getByRole("button", { name: /copy invite link/i });
    await act(async () => {
      fireEvent.click(copy);
    });
    expect(writeText).toHaveBeenCalledWith("https://app.test/invite/abc");
    const live = within(li).getByRole("button", { name: /copied/i });
    expect(live).not.toHaveAttribute("aria-live");
    await act(async () => {
      vi.advanceTimersByTime(2100);
    });
    expect(within(li).getByRole("button", { name: /copy invite link/i })).toBeInTheDocument();
  });
});

describe("TeamTab focus and announcements", () => {
  const status = () => screen.getByTestId("team-status");

  it("has one always-mounted polite status region", async () => {
    await renderTab();
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status")).toHaveAttribute("data-testid", "team-status");
  });

  it("focuses the designation input on edit, and returns focus to the row's edit button on cancel", async () => {
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Edit designation for Dana Dev" }));
    const input = screen.getByLabelText("Designation for Dana Dev");
    await waitFor(() => expect(input).toHaveFocus());
    fireEvent.click(
      screen.getByRole("button", { name: "Cancel editing designation for Dana Dev" }),
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Edit designation for Dana Dev" })).toHaveFocus(),
    );
  });

  it("returns focus to the edit button after saving and announces it", async () => {
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Edit designation for Dana Dev" }));
    fireEvent.change(screen.getByLabelText("Designation for Dana Dev"), {
      target: { value: "QA" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save designation for Dana Dev" }));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Edit designation for Dana Dev" })).toHaveFocus(),
    );
    expect(status()).toHaveTextContent("Designation updated for Dana Dev");
  });

  it("keeps focus on the Save button while saving (aria-disabled, not disabled)", async () => {
    let release: () => void = () => {};
    api.updateProjectMember.mockReturnValue(new Promise<void>((r) => (release = r)));
    await renderTab();
    fireEvent.click(screen.getByRole("button", { name: "Edit designation for Dana Dev" }));
    fireEvent.change(screen.getByLabelText("Designation for Dana Dev"), {
      target: { value: "QA" },
    });
    const save = screen.getByRole("button", { name: "Save designation for Dana Dev" });
    save.focus();
    fireEvent.click(save);
    await waitFor(() => expect(api.updateProjectMember).toHaveBeenCalled());
    expect(save).not.toBeDisabled();
    expect(save).toHaveAttribute("aria-disabled", "true");
    expect(save).toHaveFocus();
    await act(async () => release());
  });

  it("moves focus to the Team heading after a removal and announces it", async () => {
    await renderTab();
    api.listProjectMembers.mockResolvedValue([owner, client]);
    fireEvent.click(screen.getByRole("button", { name: "Remove Dana Dev" }));
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(screen.queryByText("dev@example.test")).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole("heading", { level: 2 })).toHaveFocus());
    expect(status()).toHaveTextContent("Removed Dana Dev");
  });

  it("announces a permission change", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Permission for Dana Dev"), {
      target: { value: "viewer" },
    });
    await waitFor(() => expect(status()).toHaveTextContent("Role changed for Dana Dev"));
  });

  it("announces a successful add", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "n@example.test" } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "Tester" } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    await waitFor(() => expect(status()).toHaveTextContent("Added n@example.test"));
  });
});

describe("TeamTab duplicate people", () => {
  it.each([
    ["an existing developer", "dev@example.test"],
    ["the client", "cli@example.test"],
    ["the owner, in other letter case and with spaces", "  OWN@Example.test "],
  ])("rejects %s without calling the API", async (_label, typed) => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: typed } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "Tester" } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That person is already on this project. Change their role in the list below.",
    );
    expect(api.addProjectMember).not.toHaveBeenCalled();
  });
});

describe("TeamTab add-person errors sit next to the form", () => {
  const form = () => screen.getByRole("form", { name: "Add person" });
  const submitButton = () => within(form()).getByRole("button", { name: "Add person" });
  const above = (a: Element, b: Element) =>
    Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

  it("shows the duplicate-email error inside the form, above the submit button, and focuses the email", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "dev@example.test" } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "Tester" } });
    fireEvent.click(submitButton());
    const alert = await within(form()).findByRole("alert");
    expect(alert).toHaveTextContent("That person is already on this project.");
    expect(above(alert, submitButton())).toBe(true);
    // Not also rendered at the top of the card.
    expect(screen.getAllByRole("alert")).toHaveLength(1);
    const email = screen.getByLabelText("Email");
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(email.getAttribute("aria-describedby")).toContain(alert.id);
    expect(email).toHaveFocus();
    expect(api.addProjectMember).not.toHaveBeenCalled();
  });

  it("puts an invalid-email error in the form and focuses the email", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "nope" } });
    fireEvent.click(submitButton());
    expect(await within(form()).findByRole("alert")).toHaveTextContent(/valid email/i);
    expect(screen.getByLabelText("Email")).toHaveFocus();
  });

  it("puts a designation error in the form and focuses the designation", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "n@example.test" } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "  " } });
    fireEvent.click(submitButton());
    const alert = await within(form()).findByRole("alert");
    expect(alert).toHaveTextContent(/designation/i);
    const des = screen.getByLabelText("Designation");
    expect(des).toHaveAttribute("aria-invalid", "true");
    expect(des).toHaveFocus();
    expect(screen.getByLabelText("Email")).not.toHaveAttribute("aria-invalid", "true");
  });

  it("puts a server error from adding in the form, above the submit button", async () => {
    api.addProjectMember.mockRejectedValue(new Error("Seat limit reached"));
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "n@example.test" } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "Developer" } });
    fireEvent.click(submitButton());
    const alert = await within(form()).findByRole("alert");
    expect(alert).toHaveTextContent("Seat limit reached");
    expect(above(alert, submitButton())).toBe(true);
    expect(screen.getAllByRole("alert")).toHaveLength(1);
  });

  it("clears the form error and the invalid mark once the field is edited", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "dev@example.test" } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "Tester" } });
    fireEvent.click(submitButton());
    await within(form()).findByRole("alert");
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.test" } });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Email")).not.toHaveAttribute("aria-invalid", "true");
  });

  it("keeps errors from list actions (role change, remove) at the top of the card", async () => {
    api.updateProjectMember.mockRejectedValue(new Error("Could not change that"));
    await renderTab();
    fireEvent.change(screen.getByLabelText("Permission for Dana Dev"), {
      target: { value: "viewer" },
    });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Could not change that");
    expect(form().contains(alert)).toBe(false);
  });
});

describe("TeamTab invite link", () => {
  const pending = member({
    userId: "u-new",
    email: "new@example.test",
    firstName: "Nia",
    accountStatus: "invited",
    designation: "Tester",
    role: "viewer",
  });

  async function addAndGetRow(addResult: Record<string, unknown>) {
    api.addProjectMember.mockResolvedValue({
      member: {},
      created: true,
      message: "x",
      ...addResult,
    });
    await renderTab();
    api.listProjectMembers.mockResolvedValue([owner, pending]);
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.test" } });
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "Tester" } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    return (await screen.findByText("new@example.test")).closest("li")!;
  }

  it("shows the invite URL in a labelled read-only box that selects on focus", async () => {
    const li = await addAndGetRow({ emailed: true, inviteUrl: "https://app.test/invite/abc" });
    const box = within(li).getByLabelText("Invite link for Nia Dev") as HTMLInputElement;
    expect(box.value).toBe("https://app.test/invite/abc");
    expect(box).toHaveAttribute("readonly");
    const select = vi.spyOn(box, "select");
    fireEvent.focus(box);
    expect(select).toHaveBeenCalled();
  });

  it("on a clipboard failure says so honestly and keeps the link visible", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: vi.fn(async () => Promise.reject(new Error("denied"))) },
      configurable: true,
    });
    const li = await addAndGetRow({ emailed: true, inviteUrl: "https://app.test/invite/abc" });
    fireEvent.click(within(li).getByRole("button", { name: /copy invite link/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/could not copy/i);
    expect(within(li).getByLabelText("Invite link for Nia Dev")).toBeVisible();
    expect(within(li).queryByRole("button", { name: /copied/i })).not.toBeInTheDocument();
  });

  it("words the notice from emailed: sent", async () => {
    await addAndGetRow({ emailed: true, inviteUrl: "https://app.test/invite/abc" });
    // Once visible, once in the screen-reader status region.
    expect(await screen.findAllByText(/Invite email sent/)).toHaveLength(2);
  });

  it("words the notice from emailed: not sent, pointing at the link", async () => {
    await addAndGetRow({ emailed: false, inviteUrl: "https://app.test/invite/abc" });
    const text =
      "Added new@example.test, but the email could not be sent. Share the invite link below.";
    expect(await screen.findAllByText(text)).toHaveLength(2);
  });
});

describe("TeamTab person picker (exact email only)", () => {
  const existing = {
    id: "u-ex",
    email: "sam@example.test",
    firstName: "Sam",
    lastName: "Smith",
    accountStatus: "active",
    isMe: false,
    isMyClient: false,
    isMyProvider: false,
  };

  it("never looks up a partial email and says why nobody is shown", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sam@exam" } });
    expect(
      await screen.findByText(/only shown when their email matches exactly/),
    ).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 400));
    expect(lookupUser).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /^Select / })).toBeNull();
  });

  it("offers an existing person on an exact email, hides the name fields and adds them by email", async () => {
    lookupUser.mockResolvedValue(existing);
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: " Sam@Example.test " } });
    const option = await screen.findByRole("button", {
      name: "Select Sam Smith (sam@example.test)",
    });
    expect(lookupUser).toHaveBeenCalledWith("sam@example.test");
    expect(screen.queryByLabelText("First name")).toBeNull();
    fireEvent.click(option);
    expect(screen.getByTestId("picker-selected")).toHaveTextContent("Sam Smith");
    fireEvent.change(screen.getByLabelText("Designation"), { target: { value: "Developer" } });
    fireEvent.click(screen.getByRole("button", { name: "Add person" }));
    await waitFor(() => expect(api.addProjectMember).toHaveBeenCalled());
    expect(api.addProjectMember.mock.calls[0]![1]).toEqual({
      email: "sam@example.test",
      designation: "Developer",
      role: "developer",
    });
    // The form resets to an empty email box.
    expect(await screen.findByLabelText("Email")).toHaveValue("");
  });

  it("lets the owner change a picked person", async () => {
    lookupUser.mockResolvedValue(existing);
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "sam@example.test" } });
    fireEvent.click(await screen.findByRole("button", { name: /Select Sam Smith/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Change email/ }));
    expect(screen.getByLabelText("Email")).toBeInTheDocument();
  });

  it("does not offer someone already on the project", async () => {
    lookupUser.mockResolvedValue({ ...existing, id: "u-dev", email: "dev@example.test" });
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "dev@example.test" } });
    expect(await screen.findByText("That person is already on this project.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Select / })).toBeNull();
  });

  it("does not ask for a name when no account has the email", async () => {
    await renderTab();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "new@example.test" } });
    expect(await screen.findByText(/No account has this email yet/)).toBeInTheDocument();
    expect(screen.queryByLabelText("First name")).toBeNull();
    expect(screen.queryByLabelText("Last name")).toBeNull();
  });
});
