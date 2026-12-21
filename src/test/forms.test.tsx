import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockApi, renderAt } from "./helpers";

const user = {
  id: "u1",
  email: "new@notrap.co",
  firstName: "Nia",
  lastName: "Test",
  roles: ["provider", "client"],
  isProvider: true,
  isClient: true,
};

let redirects: string[] = [];

beforeEach(() => {
  // jsdom can't navigate: capture `window.location.href = ...` so tests can assert where the app sends people.
  redirects = [];
  Object.defineProperty(window, "location", {
    configurable: true,
    value: {
      get href() {
        return "http://localhost/";
      },
      set href(v: string) {
        redirects.push(v);
      },
      origin: "http://localhost",
      pathname: "/",
      search: "",
      hash: "",
      assign: (u: string) => redirects.push(String(u)),
      replace: (u: string) => redirects.push(String(u)),
    },
  });
  localStorage.clear();
  // every test starts with the cookie notice dismissed so it never covers a field
  localStorage.setItem("notrap_consent", "declined");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const fill = (label: RegExp | string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("Sign up form", () => {
  it("does not ask whether you are a provider or a client", async () => {
    await renderAt("/auth/signup");
    expect(await screen.findByRole("heading", { name: /create account/i })).toBeInTheDocument();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByText(/service provider/i)).toBeNull();
  });

  it("sends no role, shows the code step, rejects a wrong code and accepts the right one", async () => {
    const api = mockApi({
      "POST /auth/signup": { status: 201, body: { requiresVerification: true, email: "new@notrap.co" } },
      "POST /auth/verify-otp": (b) =>
        b.otp === "123456"
          ? { body: { accessToken: "a", refreshToken: "r", user } }
          : { status: 400, body: { error: { code: "bad_request", message: "Incorrect code" } } },
    });
    await renderAt("/auth/signup");
    await screen.findByRole("heading", { name: /create account/i });

    fill(/first name/i, "Nia");
    fill(/last name/i, "Test");
    fill(/email address/i, "new@notrap.co");
    fill(/^password/i, "Passw0rd!x");
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));

    expect(await screen.findByText(/check your email/i)).toBeInTheDocument();
    const signupCall = api.calls.find((c) => c.key === "POST /auth/signup")!;
    expect(signupCall.body).toMatchObject({ email: "new@notrap.co", firstName: "Nia", lastName: "Test" });
    expect(signupCall.body).not.toHaveProperty("role");

    const code = screen.getByLabelText(/6-digit verification code/i);
    fireEvent.change(code, { target: { value: "000000" } });
    fireEvent.click(screen.getByRole("button", { name: /verify/i }));
    expect(await screen.findByText("Incorrect code")).toBeInTheDocument();
    expect(localStorage.getItem("notrap_access")).toBeNull();

    fireEvent.change(code, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: /verify/i }));
    await waitFor(() => expect(localStorage.getItem("notrap_access")).toBe("a"));
    expect(JSON.parse(localStorage.getItem("notrap_user")!)).toMatchObject({ isProvider: true, isClient: true });
    // everyone lands on the projects list, whatever their account roles
    expect(redirects).toEqual(["/projects"]);
  });

  it("shows the server's message when the email is taken", async () => {
    mockApi({
      "POST /auth/signup": { status: 409, body: { error: { code: "conflict", message: "An account with this email already exists" } } },
    });
    await renderAt("/auth/signup");
    await screen.findByRole("heading", { name: /create account/i });
    fill(/first name/i, "Nia");
    fill(/last name/i, "Test");
    fill(/email address/i, "taken@notrap.co");
    fill(/^password/i, "Passw0rd!x");
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent("An account with this email already exists");
  });

  it("sends an invited person to /projects too once the code is accepted", async () => {
    mockApi({
      "POST /auth/signup": { status: 201, body: { requiresVerification: true, email: "invited@notrap.co" } },
      "POST /auth/verify-otp": { body: { accessToken: "a", refreshToken: "r", user } },
    });
    await renderAt("/auth/signup?email=invited%40notrap.co&invited=1");
    await screen.findByRole("heading", { name: /create account/i });
    fill(/first name/i, "Ivy");
    fill(/last name/i, "Guest");
    fill(/^password/i, "Passw0rd!x");
    fireEvent.click(screen.getByRole("button", { name: /create account/i }));
    fireEvent.change(await screen.findByLabelText(/6-digit verification code/i), { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: /verify/i }));
    await waitFor(() => expect(redirects).toEqual(["/projects"]));
  });

  it("prefills and locks the email when arriving from an invite link", async () => {
    await renderAt("/auth/signup?email=invited%40notrap.co&invited=1");
    const email = (await screen.findByLabelText(/email address/i)) as HTMLInputElement;
    expect(email.value).toBe("invited@notrap.co");
    expect(email.readOnly).toBe(true);
    expect(screen.getByText(/you've been invited/i)).toBeInTheDocument();
  });
});

describe("Sign in form", () => {
  it("has a plain Sign in button and no mention of a dashboard", async () => {
    await renderAt("/auth/signin");
    await screen.findByRole("heading", { name: /sign in|welcome/i });
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(document.body.textContent ?? "").not.toMatch(/dashboard/i);
  });

  it("shows an error for a wrong password", async () => {
    mockApi({ "POST /auth/signin": { status: 401, body: { error: { code: "unauthorized", message: "Invalid email or password" } } } });
    await renderAt("/auth/signin");
    await screen.findByRole("heading", { name: /sign in|welcome/i });
    fill(/email address/i, "a@notrap.co");
    fill(/^password/i, "nope-nope");
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText("Invalid email or password")).toBeInTheDocument();
    expect(localStorage.getItem("notrap_access")).toBeNull();
  });

  it("sends an unverified account to the code step", async () => {
    mockApi({ "POST /auth/signin": { status: 403, body: { error: { code: "email_not_verified", message: "Please verify your email." } } } });
    await renderAt("/auth/signin");
    await screen.findByRole("heading", { name: /sign in|welcome/i });
    fill(/email address/i, "a@notrap.co");
    fill(/^password/i, "Passw0rd!x");
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    expect(await screen.findByText(/check your email/i)).toBeInTheDocument();
  });

  it("stores the session on success", async () => {
    mockApi({ "POST /auth/signin": { body: { accessToken: "tok", refreshToken: "ref", user } } });
    await renderAt("/auth/signin");
    await screen.findByRole("heading", { name: /sign in|welcome/i });
    fill(/email address/i, "a@notrap.co");
    fill(/^password/i, "Passw0rd!x");
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(localStorage.getItem("notrap_access")).toBe("tok"));
    expect(redirects).toEqual(["/projects"]);
  });

  it("lands on /projects even if the user last used the client side", async () => {
    localStorage.setItem("notrap_last_side", "client");
    mockApi({ "POST /auth/signin": { body: { accessToken: "tok", refreshToken: "ref", user } } });
    await renderAt("/auth/signin");
    await screen.findByRole("heading", { name: /sign in|welcome/i });
    fill(/email address/i, "a@notrap.co");
    fill(/^password/i, "Passw0rd!x");
    fireEvent.click(screen.getByRole("button", { name: /sign in/i }));
    await waitFor(() => expect(redirects).toEqual(["/projects"]));
  });

  it("sends an already-signed-in visitor straight to their projects", async () => {
    localStorage.setItem("notrap_access", "tok");
    localStorage.setItem("notrap_user", JSON.stringify(user));
    localStorage.setItem("notrap_last_side", "provider");
    await renderAt("/auth/signin");
    await waitFor(() => expect(redirects).toEqual(["/projects"]));
  });
});

describe("Forgot password form", () => {
  it("confirms without revealing whether the account exists", async () => {
    const api = mockApi({ "POST /auth/forgot-password": { body: { ok: true } } });
    await renderAt("/auth/forgot-password");
    await screen.findByRole("heading", { name: /forgot|reset/i });
    fill(/email/i, "anyone@notrap.co");
    fireEvent.click(screen.getByRole("button", { name: /send reset/i }));
    expect(await screen.findByText(/check your inbox/i)).toBeInTheDocument();
    expect(api.calls[0]!.body).toEqual({ email: "anyone@notrap.co" });
  });
});
