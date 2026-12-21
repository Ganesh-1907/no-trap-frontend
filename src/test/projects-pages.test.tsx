import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockApi as baseMockApi, renderAt } from "./helpers";

/** The exact-email lookups the wizard's pickers make: only these whole addresses find someone. */
const person = (id: string, email: string, firstName: string, lastName: string, over = {}) => ({
  id,
  email,
  firstName,
  lastName,
  accountStatus: "active",
  isMe: false,
  isMyClient: false,
  isMyProvider: false,
  ...over,
});
const people: Record<string, object> = {
  "c@example.test": person("c1", "c@example.test", "Cleo", "Client", { isMyClient: true }),
  "gone@example.test": person("c2", "gone@example.test", "Old", "Link"),
  "pat@example.test": person("p1", "pat@example.test", "Pat", "Provider", { isMyProvider: true }),
};
const mockApi: typeof baseMockApi = (routes) =>
  baseMockApi({
    "POST /users/lookup": (b: { email?: string }) => ({
      body: {
        user:
          people[
            String(b?.email ?? "")
              .trim()
              .toLowerCase()
          ] ?? null,
      },
    }),
    ...routes,
  });

const toastSuccess = vi.fn();
vi.mock("sonner", () => ({
  toast: { success: (...a: unknown[]) => toastSuccess(...a), error: vi.fn() },
  Toaster: () => null,
}));

const me = {
  id: "u1",
  email: "me@notrap.co",
  firstName: "Me",
  lastName: "Owner",
  roles: ["provider", "client"],
  isProvider: true,
  isClient: true,
};

function signIn() {
  localStorage.setItem("notrap_access", "tok");
  localStorage.setItem("notrap_user", JSON.stringify(me));
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("notrap_consent", "declined");
  toastSuccess.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const row = (over: Record<string, unknown> = {}) => ({
  id: "NT0000001",
  title: "Website rebuild",
  status: "draft",
  created_at: "2026-12-01T00:00:00Z",
  provider_email: "me@notrap.co",
  provider_first_name: "Me",
  provider_last_name: "Owner",
  client_email: "c@example.test",
  client_first_name: "Cleo",
  client_last_name: "Client",
  provider_phone: null,
  client_phone: null,
  item_count: 0,
  approved_item_count: 0,
  changes_count: 0,
  pending_count: 0,
  client_approved_at: null,
  provider_approved_at: null,
  my_role: "owner",
  my_designation: "Owner",
  member_count: 3,
  ...over,
});

describe("Projects list", () => {
  it("asks a signed-out visitor to sign in", async () => {
    mockApi({});
    await renderAt("/projects");
    expect(await screen.findByText(/sign in to continue/i)).toBeInTheDocument();
  });

  it("has one heading and a New project link, and shows each project as a ledger row", async () => {
    signIn();
    mockApi({
      "GET /agreements": {
        body: {
          agreements: [
            row(),
            row({ id: "NT0000002", title: "Mobile app", status: "approved", item_count: 1 }),
          ],
        },
      },
    });
    await renderAt("/projects");

    expect(await screen.findByText("Website rebuild")).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Your projects");
    expect(screen.getAllByRole("link", { name: /new project/i })[0]).toHaveAttribute(
      "href",
      "/projects/new",
    );
    for (const h of [
      "Agreement ID",
      "Project Name",
      "Client / Provider",
      "Mobile / Contact",
      "Start Date",
      "Items",
      "Status",
      "Activity",
      "Actions",
    ])
      expect(screen.getByRole("columnheader", { name: new RegExp(h, "i") })).toBeInTheDocument();

    const tr = screen.getByText("Website rebuild").closest("tr")!;
    expect(within(tr).getByRole("link", { name: "NT0000001" })).toHaveAttribute(
      "href",
      "/projects/NT0000001",
    );
    expect(within(tr).getByText("Draft")).toBeInTheDocument();
    expect(within(tr).getByText("Cleo Client")).toBeInTheDocument();
    expect(within(tr).getByText("0 items")).toBeInTheDocument();
    expect(
      within(tr).getByRole("button", { name: /actions for website rebuild/i }),
    ).toBeInTheDocument();
    const approved = screen.getByText("Mobile app").closest("tr")!;
    expect(within(approved).getByText("Active / Approved")).toBeInTheDocument();
    expect(within(approved).getByText("1 item")).toBeInTheDocument();
  });

  it("filters by search only after Apply", async () => {
    signIn();
    mockApi({
      "GET /agreements": {
        body: { agreements: [row(), row({ id: "NT0000002", title: "Mobile app" })] },
      },
    });
    await renderAt("/projects");
    await screen.findByText("Website rebuild");
    fireEvent.change(screen.getByLabelText(/search projects/i), { target: { value: "mobile" } });
    expect(screen.getByText("Website rebuild")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^apply$/i }));
    expect(screen.queryByText("Website rebuild")).toBeNull();
    expect(screen.getByText("Mobile app")).toBeInTheDocument();
  });

  it("shows an empty state that points at New project", async () => {
    signIn();
    mockApi({ "GET /agreements": { body: { agreements: [] } } });
    await renderAt("/projects");
    expect(await screen.findByText(/no projects yet/i)).toBeInTheDocument();
  });

  it("shows 'Sent to client' in the Status column once a project is sent", async () => {
    signIn();
    mockApi({
      "GET /agreements": { body: { agreements: [row({ status: "waiting_for_client" })] } },
    });
    await renderAt("/projects");
    const tr = (await screen.findByText("Website rebuild")).closest("tr")!;
    expect(within(tr).getByText("Sent to client")).toBeInTheDocument();
  });

  it("shows 'You are: Provider' for an owner", async () => {
    signIn();
    mockApi({ "GET /agreements": { body: { agreements: [row()] } } });
    await renderAt("/projects");
    const card = (await screen.findByText("Website rebuild")).closest("tr")!;
    expect(card).toHaveTextContent("You are: Provider");
  });

  it("shows a member's designation as plain text, never as markup", async () => {
    signIn();
    mockApi({
      "GET /agreements": {
        body: {
          agreements: [
            row({
              my_role: "developer",
              my_designation: "<script>x</script>",
              provider_email: "p@example.test",
            }),
          ],
        },
      },
    });
    await renderAt("/projects");
    const card = (await screen.findByText("Website rebuild")).closest("tr")!;
    expect(card).toHaveTextContent("You are: <script>x</script>");
    expect(card.querySelector("script")).toBeNull();
    expect(document.querySelector("main script")).toBeNull();
  });
});

describe("New project", () => {
  const clients = {
    clients: [
      {
        client_user_id: "c1",
        client_email: "c@example.test",
        client_first_name: "Cleo",
        client_last_name: "Client",
        client_account_status: "active",
        link_status: "active",
      },
      {
        client_user_id: "c2",
        client_email: "gone@example.test",
        client_first_name: "Old",
        client_last_name: "Link",
        client_account_status: "active",
        link_status: "revoked",
      },
    ],
  };

  /** The replies a freshly created project needs on steps 3-5. */
  const created = (id: string, over: Record<string, unknown> = {}, myRole = "owner") => ({
    [`GET /agreements/${id}`]: {
      body: {
        agreement: row({ id, title: "Shop", my_role: myRole, ...over }),
        items: [],
        side: myRole === "client" ? "client" : "provider",
        myRole,
        myDesignation: myRole === "owner" ? "Owner" : null,
        canViewFinancials: true,
      },
    },
    [`GET /agreements/${id}/members`]: { body: { members: [] } },
    [`GET /agreements/${id}/scopes`]: { body: { scopes: [] } },
    [`GET /agreements/${id}/change-requests`]: { body: { changeRequests: [] } },
  });

  const fill = (label: RegExp | string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const next = () => fireEvent.click(screen.getByRole("button", { name: /^next$/i }));
  const currentStep = () =>
    within(screen.getByRole("navigation", { name: "Steps" })).getByText(
      (_t, el) => el?.getAttribute("aria-current") === "step",
    );

  /** Open the form and pick "I am the service provider", which every provider-side test starts with. */
  const renderForm = async (url: string) => {
    const router = await renderAt(url);
    fireEvent.click(await screen.findByLabelText(/i am the service provider/i));
    return router;
  };
  /** Type the client's email; the account is linked when the project is created. */
  const pickClient = async () => {
    fireEvent.change(await screen.findByLabelText(/^client/i), {
      target: { value: "c@example.test" },
    });
  };
  /** Fill step 1 as the provider with client c1. */
  const fillBasics = async () => {
    fill(/project title/i, "Shop");
    await pickClient();
  };

  it("lays out five steps in a full-width rail, with no Review step", async () => {
    signIn();
    mockApi({ "GET /clients": { body: clients } });
    await renderForm("/projects/new");
    const rail = screen.getByRole("navigation", { name: "Steps" });
    expect(
      within(rail)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual([
      "Step 1: Basic details",
      "Step 2: Commercial terms",
      "Step 3: Documents",
      "Step 4: Scope of Work",
      "Step 5: Team",
    ]);
    expect(currentStep()).toHaveTextContent("Basic details");
    expect(screen.queryByText(/review & send/i)).toBeNull();
    // No centred, capped box around the wizard.
    expect(document.querySelector("main .max-w-\\[1280px\\], main .max-w-2xl")).toBeNull();
  });

  it("asks whether you are the service provider or the client before anything else", async () => {
    signIn();
    const api = mockApi({
      "GET /clients": { body: clients },
      "GET /clients/my-providers": { body: { providers: [] } },
    });
    await renderAt("/projects/new");
    fill(/project title/i, "Shop");
    fireEvent.click(await screen.findByRole("button", { name: /^next$/i }));
    expect(
      await screen.findByText(/choose whether you are the service provider or the client/i),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/^client/i)).toBeNull();
    expect(currentStep()).toHaveTextContent("Basic details");
    expect(api.calls.some((c) => c.key === "POST /agreements")).toBe(false);
  });

  it("as the client, names a service provider by email and creates with {title, providerEmail}", async () => {
    signIn();
    const api = mockApi({
      "POST /agreements": { status: 201, body: { agreement: { id: "NT0000001" } } },
      ...created("NT0000001", {}, "client"),
    });
    const router = await renderAt("/projects/new");
    fireEvent.click(await screen.findByLabelText(/i am the client/i));
    fireEvent.change(await screen.findByLabelText(/^service provider/i), {
      target: { value: " Pat@Example.test " },
    });
    fill(/project title/i, "Shop");
    next();
    expect(await screen.findByRole("heading", { name: /commercial terms/i })).toBeInTheDocument();
    next();
    // The client can't add agreement items; the Documents step says the provider does.
    expect(await screen.findByText(/the service provider adds the documents/i)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/projects/new");
    const post = api.calls.find((c) => c.key === "POST /agreements")!;
    expect(post.body).toEqual({ title: "Shop", providerEmail: "pat@example.test" });
  });

  it("has one heading, a labelled title and one email field for the other side", async () => {
    signIn();
    await renderForm("/projects/new");

    expect(
      await screen.findByRole("heading", { level: 1, name: /new project/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    // A plain email box, not a list or a picker.
    const box = await screen.findByLabelText(/^client/i);
    expect(box).toHaveAttribute("type", "email");
    expect(box).toHaveAttribute("placeholder", "name@example.com");
    expect(screen.queryByText(/cleo client/i)).toBeNull();
    expect(screen.queryByRole("option")).toBeNull();
    expect(screen.queryByRole("link", { name: /add a new client/i })).toBeNull();
    // The commercial terms are their own step, not on step 1.
    expect(screen.queryByLabelText(/^amount/i)).toBeNull();
  });

  it("shows an error and stays when the title is empty", async () => {
    signIn();
    const api = mockApi({ "GET /clients": { body: clients } });
    const router = await renderForm("/projects/new");
    await fillBasics();
    fill(/project title/i, "");
    next();
    expect(await screen.findByRole("alert")).toHaveTextContent(/project name/i);
    expect(currentStep()).toHaveTextContent("Basic details");
    expect(api.calls.some((c) => c.key === "POST /agreements")).toBe(false);
    expect(router.state.location.pathname).toBe("/projects/new");
  });

  it("asks for a client when none is chosen", async () => {
    signIn();
    const api = mockApi({ "GET /clients": { body: clients } });
    await renderForm("/projects/new");
    await screen.findByLabelText(/^client/i);
    fill(/project title/i, "Shop");
    next();
    expect(await screen.findByRole("alert")).toHaveTextContent(/client/i);
    expect(api.calls.some((c) => c.key === "POST /agreements")).toBe(false);
  });

  it("rejects a title over 200 characters", async () => {
    signIn();
    const api = mockApi({ "GET /clients": { body: clients } });
    await renderForm("/projects/new");
    await fillBasics();
    fill(/project title/i, "x".repeat(201));
    next();
    expect(await screen.findByRole("alert")).toHaveTextContent(/200/);
    expect(api.calls.some((c) => c.key === "POST /agreements")).toBe(false);
  });

  it("saves the draft when the Commercial terms step is left, then shows Documents", async () => {
    signIn();
    const api = mockApi({
      "GET /clients": { body: clients },
      "POST /agreements": { status: 201, body: { agreement: { id: "NT0000009" } } },
      ...created("NT0000009"),
    });
    const router = await renderForm("/projects/new");
    await fillBasics();
    fill(/project title/i, "  Shop  ");
    next();

    expect(await screen.findByRole("heading", { name: /commercial terms/i })).toBeInTheDocument();
    expect(api.calls.some((c) => c.key === "POST /agreements")).toBe(false);
    next();

    expect(await screen.findByRole("heading", { name: /^documents$/i })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /^voice records$/i })).toBeNull();
    expect(currentStep()).toHaveTextContent("Documents");
    expect(
      within(screen.getByRole("navigation", { name: "Steps" })).getAllByText(/\(done\)/),
    ).toHaveLength(2);
    expect(router.state.location.pathname).toBe("/projects/new");
    const post = api.calls.find((c) => c.key === "POST /agreements")!;
    expect(post.body).toEqual({ title: "Shop", clientEmail: "c@example.test" });
    expect(toastSuccess).toHaveBeenCalledWith("Draft saved. Add the documents next.");
  });

  it("goes through Scope of Work and Team; Create project goes to the list and sends nothing", async () => {
    signIn();
    const api = mockApi({
      "GET /clients": { body: clients },
      "POST /agreements": { status: 201, body: { agreement: { id: "NT0000011" } } },
      ...created("NT0000011"),
      "GET /agreements": { body: { agreements: [row({ id: "NT0000011", title: "Shop" })] } },
    });
    const router = await renderForm("/projects/new");
    await fillBasics();
    next();
    await screen.findByRole("heading", { name: /commercial terms/i });
    next();
    await screen.findByRole("heading", { name: /^documents$/i });
    next();
    expect(await screen.findByRole("heading", { name: /^scope of work$/i })).toBeInTheDocument();
    next();
    // Leaving Scope of Work first saves any pending scope edits, so the step changes a tick later.
    await waitFor(() => expect(currentStep()).toHaveTextContent("Team"));
    expect(screen.queryByRole("button", { name: /^next$/i })).toBeNull();
    fireEvent.click(await screen.findByRole("button", { name: /^create project$/i }));

    await waitFor(() => expect(router.state.location.pathname).toBe("/projects"));
    expect(toastSuccess).toHaveBeenCalledWith("Project created.");
    expect(api.calls.filter((c) => c.key === "POST /agreements")).toHaveLength(1);
    expect(api.calls.some((c) => c.key.endsWith("/status"))).toBe(false);
  });

  it("after the draft exists, Back shows the client email editable and Next renames instead of creating again", async () => {
    signIn();
    const api = mockApi({
      "GET /clients": { body: clients },
      "POST /agreements": { status: 201, body: { agreement: { id: "NT0000012" } } },
      ...created("NT0000012"),
      "PATCH /agreements/NT0000012": { body: { ok: true } },
    });
    await renderForm("/projects/new");
    await fillBasics();
    next();
    await screen.findByRole("heading", { name: /commercial terms/i });
    next();
    await screen.findByRole("heading", { name: /^documents$/i });
    fireEvent.click(screen.getByRole("button", { name: /^back$/i }));
    await waitFor(() => expect(currentStep()).toHaveTextContent("Commercial terms"));
    fireEvent.click(screen.getByRole("button", { name: /^back$/i }));
    await waitFor(() => expect(currentStep()).toHaveTextContent("Basic details"));

    const client = await screen.findByLabelText(/^client/i);
    expect(client.tagName).toBe("INPUT");
    expect(client).toBeEnabled();
    expect(client).toHaveValue("c@example.test");
    expect(screen.getByLabelText(/i am the client/i)).toBeDisabled();
    fill(/project title/i, "Shop v2");
    next();
    await screen.findByRole("heading", { name: /commercial terms/i });
    expect(api.calls.find((c) => c.key === "PATCH /agreements/NT0000012")?.body).toEqual({
      title: "Shop v2",
    });
    expect(api.calls.filter((c) => c.key === "POST /agreements")).toHaveLength(1);
  });

  it("sends the commercial terms only when they were filled in", async () => {
    signIn();
    const api = mockApi({
      "GET /clients": { body: clients },
      "POST /agreements": { status: 201, body: { agreement: { id: "NT0000010" } } },
      ...created("NT0000010"),
    });
    await renderForm("/projects/new");
    await fillBasics();
    next();
    await screen.findByRole("heading", { name: /commercial terms/i });
    fill(/^amount/i, "1500.50");
    fill(/payment terms/i, "Net 30");
    next();
    await waitFor(() => expect(api.calls.some((c) => c.key === "POST /agreements")).toBe(true));
    expect(api.calls.find((c) => c.key === "POST /agreements")!.body).toMatchObject({
      title: "Shop",
      clientEmail: "c@example.test",
      billingType: "fixed",
      currency: "USD",
      amountCents: 150050,
      paymentTerms: "Net 30",
    });
  });

  describe("field validation", () => {
    async function open(path = "/projects/new") {
      signIn();
      const api = mockApi({ "GET /clients": { body: clients } });
      await renderForm(path);
      await screen.findByLabelText(/^client/i);
      return api;
    }
    /** Step 1 filled in, now on Commercial terms. */
    async function openTerms() {
      const api = await open();
      fill(/project title/i, "Shop");
      await pickClient();
      next();
      await screen.findByRole("heading", { name: /commercial terms/i });
      return api;
    }
    const posted = (api: Awaited<ReturnType<typeof open>>) =>
      api.calls.some((c) => c.key === "POST /agreements");

    it.each([
      ["Amount", /^amount/i, "abc"],
      ["Amount", /^amount/i, "-5"],
      ["Amount", /^amount/i, "1.2.3"],
      ["Deposit", /^deposit/i, "lots"],
      ["Deposit", /^deposit/i, "-1"],
    ])(
      "rejects an unparseable or negative %s (%s) with an inline error, without creating",
      async (_n, label, value) => {
        const api = await openTerms();
        fill(label, value);
        next();

        const field = screen.getByLabelText(label);
        expect(field).toHaveAttribute("aria-invalid", "true");
        const alert = await screen.findByRole("alert");
        expect(alert.id).toBeTruthy();
        expect(field.getAttribute("aria-describedby")).toContain(alert.id);
        expect(alert).toHaveTextContent(/amount|deposit/i);
        expect(field).toHaveFocus();
        expect(posted(api)).toBe(false);
      },
    );

    it("rejects a bad hourly rate inline", async () => {
      const api = await openTerms();
      fill(/billing type/i, "hourly");
      fill(/hourly rate/i, "fast");
      next();
      const field = screen.getByLabelText(/hourly rate/i);
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(await screen.findByRole("alert")).toHaveTextContent(/hourly rate/i);
      expect(field).toHaveFocus();
      expect(posted(api)).toBe(false);
    });

    it.each(["abc", "-1", "101"])("rejects Tax %s inline", async (value) => {
      const api = await openTerms();
      fill(/tax/i, value);
      next();
      const field = screen.getByLabelText(/tax/i);
      expect(field).toHaveAttribute("aria-invalid", "true");
      expect(await screen.findByRole("alert")).toHaveTextContent(/between 0 and 100/);
      expect(field).toHaveFocus();
      expect(posted(api)).toBe(false);
    });

    it("ties the title and client errors to their fields and focuses the first invalid one", async () => {
      const api = await open();
      next();
      const name = screen.getByLabelText(/project title/i);
      const client = screen.getByLabelText(/^client/i);
      expect(name).toHaveAttribute("aria-invalid", "true");
      expect(client).toHaveAttribute("aria-invalid", "true");
      // The client email field sits right under the role cards, so it is the first invalid field.
      expect(client).toHaveFocus();
      const alerts = screen.getAllByRole("alert");
      expect(alerts).toHaveLength(2);
      expect(client.getAttribute("aria-describedby")).toContain(alerts[0]!.id);
      expect(name.getAttribute("aria-describedby")).toContain(alerts[1]!.id);
      fill(/project title/i, "Shop");
      expect(screen.getByLabelText(/project title/i)).not.toHaveAttribute("aria-invalid");
      expect(posted(api)).toBe(false);
    });

    it("still accepts a plain number, a currency-formatted number and an empty field", async () => {
      const api = await openTerms();
      fill(/^amount/i, "$1,500.50");
      fill(/^deposit/i, "0");
      next();
      await waitFor(() => expect(posted(api)).toBe(true));
      expect(api.calls.find((c) => c.key === "POST /agreements")!.body).toMatchObject({
        amountCents: 150050,
        depositCents: 0,
      });
    });
  });

  it("shows the server's message when creating fails and stays on Commercial terms", async () => {
    signIn();
    mockApi({
      "POST /agreements": {
        status: 400,
        body: { error: { code: "bad_request", message: "Enter a valid email address" } },
      },
    });
    const router = await renderForm("/projects/new");
    await fillBasics();
    next();
    await screen.findByRole("heading", { name: /commercial terms/i });
    next();
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter a valid email address");
    expect(currentStep()).toHaveTextContent("Commercial terms");
    expect(router.state.location.pathname).toBe("/projects/new");
    expect(toastSuccess).not.toHaveBeenCalled();
  });
});

describe("Edit Agreement", () => {
  const ID = "NT0000020";
  const fill = (label: RegExp | string, value: string) =>
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const next = () => fireEvent.click(screen.getByRole("button", { name: /^next$/i }));
  const detail = {
    agreement: row({
      id: ID,
      title: "Website rebuild",
      item_count: 1,
      billing_type: "fixed",
      amount_cents: 150000,
      currency: "EUR",
      payment_terms: "Net 15",
    }),
    items: [],
    side: "provider",
    myRole: "owner",
    myDesignation: "Owner",
    canViewFinancials: true,
  };

  it("opens the same wizard filled in, with the client email editable, and saves only what changed", async () => {
    signIn();
    const api = mockApi({
      [`GET /agreements/${ID}`]: { body: detail },
      [`GET /agreements/${ID}/members`]: { body: { members: [] } },
      [`PATCH /agreements/${ID}/commercials`]: { body: { ok: true } },
    });
    await renderAt(`/agreements/${ID}/edit`);
    expect(
      await screen.findByRole("heading", { level: 1, name: /edit agreement/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Steps" })).toBeInTheDocument();
    expect(await screen.findByLabelText(/project title/i)).toHaveValue("Website rebuild");
    const client = screen.getByLabelText(/^client/i);
    expect(client).toBeEnabled();
    expect(client).toHaveValue("c@example.test");

    next();
    await screen.findByRole("heading", { name: /commercial terms/i });
    expect(api.calls.some((c) => c.key === `PATCH /agreements/${ID}`)).toBe(false);
    expect(screen.getByLabelText(/^amount/i)).toHaveValue("1500.00");
    expect(screen.getByLabelText(/currency/i)).toHaveValue("EUR");
    fill(/^amount/i, "2000");
    next();
    await waitFor(() =>
      expect(api.calls.find((c) => c.key === `PATCH /agreements/${ID}/commercials`)?.body).toEqual({
        billingType: "fixed",
        currency: "EUR",
        amountCents: 200000,
        hourlyRateCents: null,
        depositCents: null,
        paymentTerms: "Net 15",
        taxPercent: null,
      }),
    );
    expect(await screen.findByRole("heading", { name: /^documents$/i })).toBeInTheDocument();
  });
});

describe("Project layout and overview", () => {
  const detail = (over: Record<string, unknown> = {}) => ({
    agreement: row({ id: "NT0000042", title: "Website rebuild", status: "accepted", ...over }),
    items: [],
    side: "provider",
    myRole: "owner",
    myDesignation: "Owner",
    canViewFinancials: true,
  });
  const cr = (n: number, title: string) => ({
    id: `cr${n}`,
    agreement_id: "NT0000042",
    number: n,
    display_id: `CR-${n}`,
    title,
    description: "d",
    status: "submitted",
    priority: "normal",
    raised_by: "u1",
    created_at: "2026-12-02T00:00:00Z",
    updated_at: "2026-12-02T00:00:00Z",
  });

  it("shows the title once, the id, 'You are:', status, people and scope counts, recent change requests and quick links", async () => {
    signIn();
    mockApi({
      "GET /agreements/NT0000042": { body: detail() },
      "GET /agreements/NT0000042/members": {
        body: {
          members: ["u1", "u2", "u3"].map((id) => ({
            user_id: id,
            email: `${id}@x.test`,
            first_name: "A",
            last_name: "B",
            role: "developer",
            status: "active",
            can_view_financials: false,
          })),
        },
      },
      "GET /agreements/NT0000042/scopes": { body: { scopes: [{ id: "s1" }, { id: "s2" }] } },
      "GET /agreements/NT0000042/change-requests": {
        body: { changeRequests: [cr(1, "Add dark mode"), cr(2, "Swap logo")] },
      },
    });
    await renderAt("/projects/NT0000042");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Website rebuild" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getAllByText("NT0000042").length).toBeGreaterThan(0);
    expect(screen.getByText(/you are:/i)).toHaveTextContent("You are: Provider");

    const people = await screen.findByText(/^people$/i);
    expect(people.parentElement).toHaveTextContent("3");
    const scope = screen.getByText(/^scope sections$/i);
    await waitFor(() => expect(scope.parentElement).toHaveTextContent("2"));
    expect(scope.parentElement).toHaveTextContent(/scope of work tab/i);
    expect(screen.queryByText(/scope entries/i)).not.toBeInTheDocument();
    expect(await screen.findByText("Add dark mode")).toBeInTheDocument();
    expect(screen.getByText("Swap logo")).toBeInTheDocument();

    const nav = screen.getByRole("navigation", { name: "Project sections" });
    expect(within(nav).getByRole("link", { name: "Overview" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    const quick = screen.getByRole("region", { name: /quick links/i });
    expect(within(quick).getByRole("link", { name: /team/i })).toHaveAttribute(
      "href",
      "/projects/NT0000042/team",
    );
  });

  it("marks only the current tab as aria-current, not Overview on every tab", async () => {
    signIn();
    mockApi({
      "GET /agreements/NT0000042": { body: detail() },
      "GET /agreements/NT0000042/members": { body: { members: [] } },
    });
    await renderAt("/projects/NT0000042/team");
    const nav = await screen.findByRole("navigation", { name: "Project sections" });
    await screen.findByRole("heading", { level: 2, name: "Team" });
    const current = within(nav)
      .getAllByRole("link")
      .filter((l) => l.getAttribute("aria-current") === "page")
      .map((l) => l.textContent);
    expect(current).toEqual(["Team"]);
  });

  it("counts scope sections from the Scope tab, not the agreement's line items", async () => {
    signIn();
    const items = ["a", "b", "c"].map((n, i) => ({
      id: `i${i}`,
      agreement_id: "NT0000042",
      section: "Scope of Work",
      name: `Item ${n}`,
      status: "draft",
      asset_id: null,
      note: null,
    }));
    mockApi({
      "GET /agreements/NT0000042": { body: { ...detail(), items } },
      "GET /agreements/NT0000042/members": { body: { members: [] } },
      "GET /agreements/NT0000042/scopes": { body: { scopes: [{ id: "s1" }] } },
      "GET /agreements/NT0000042/change-requests": { body: { changeRequests: [] } },
    });
    await renderAt("/projects/NT0000042");
    const scope = await screen.findByText(/^scope sections$/i);
    await waitFor(() => expect(scope.parentElement).toHaveTextContent("1"));
    expect(scope.parentElement).not.toHaveTextContent("3");
  });

  it("says so when the project cannot be loaded", async () => {
    signIn();
    mockApi({
      "GET /agreements/NT0000404": {
        status: 404,
        body: { error: { code: "not_found", message: "Agreement not found" } },
      },
    });
    await renderAt("/projects/NT0000404");
    expect(
      await screen.findByRole("heading", { level: 1, name: /project not found/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /back to projects/i })).toHaveAttribute(
      "href",
      "/projects",
    );
  });

  it("asks a signed-out visitor to sign in", async () => {
    mockApi({});
    await renderAt("/projects/NT0000042");
    expect(await screen.findByText(/sign in to continue/i)).toBeInTheDocument();
  });
});
