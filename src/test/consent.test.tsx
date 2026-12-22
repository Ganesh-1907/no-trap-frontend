import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderAt } from "./helpers";

const gtm = () => document.querySelector("script[data-notrap-gtm]") as HTMLScriptElement | null;

beforeEach(() => {
  localStorage.clear();
  gtm()?.remove();
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("Cookie consent and analytics", () => {
  it("shows the notice on a first visit and loads nothing before a choice", async () => {
    vi.stubEnv("PROD", true);
    await renderAt("/faq");
    expect(await screen.findByRole("region", { name: /cookie preferences/i })).toBeInTheDocument();
    expect(gtm()).toBeNull();
  });

  it("'Essential only' hides the notice, remembers the choice and never loads analytics", async () => {
    vi.stubEnv("PROD", true);
    await renderAt("/faq");
    fireEvent.click(await screen.findByRole("button", { name: /essential only/i }));
    expect(localStorage.getItem("notrap_consent")).toBe("declined");
    expect(screen.queryByRole("region", { name: /cookie preferences/i })).toBeNull();
    expect(gtm()).toBeNull();
  });

  it("loads Google Tag Manager only after accepting", async () => {
    vi.stubEnv("PROD", true);
    await renderAt("/faq");
    const accept = await screen.findByRole("button", { name: /accept analytics/i });
    expect(gtm()).toBeNull();
    fireEvent.click(accept);
    expect(localStorage.getItem("notrap_consent")).toBe("accepted");
    await waitFor(() =>
      expect(gtm()?.src).toBe("https://www.googletagmanager.com/gtm.js?id=GTM-KJNVS28Q"),
    );
  });

  it("never loads Google Tag Manager after 'Essential only' or outside production", async () => {
    vi.stubEnv("PROD", true);
    await renderAt("/faq");
    fireEvent.click(await screen.findByRole("button", { name: /essential only/i }));
    expect(gtm()).toBeNull();
    cleanup();
    localStorage.setItem("notrap_consent", "accepted");
    vi.stubEnv("PROD", false);
    await renderAt("/faq");
    await screen.findByRole("heading", { level: 1 });
    expect(gtm()).toBeNull();
  });

  it.each(["/auth/reset-password?token=secret", "/auth/signup?email=a%40b.com&invited=1"])(
    "keeps Google Tag Manager off %s",
    async (url) => {
      localStorage.setItem("notrap_consent", "accepted");
      vi.stubEnv("PROD", true);
      await renderAt(url);
      await screen.findByRole("heading", { level: 1 });
      expect(gtm()).toBeNull();
    },
  );

  it("never loads analytics outside production, even after accepting", async () => {
    vi.stubEnv("PROD", false);
    await renderAt("/faq");
    fireEvent.click(await screen.findByRole("button", { name: /accept analytics/i }));
    expect(gtm()).toBeNull();
  });

  it("stays hidden on later visits and the footer link reopens it", async () => {
    localStorage.setItem("notrap_consent", "accepted");
    vi.stubEnv("PROD", true);
    await renderAt("/faq");
    await screen.findByRole("heading", { level: 1 });
    expect(screen.queryByRole("region", { name: /cookie preferences/i })).toBeNull();
    await waitFor(() => expect(gtm()).not.toBeNull()); // a returning, consenting visitor is counted
    window.dispatchEvent(new Event("notrap:cookie-settings"));
    expect(await screen.findByText(/current choice: analytics on/i)).toBeInTheDocument();
  });
});
