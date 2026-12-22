import { readFileSync } from "node:fs";
import path from "node:path";
import { cleanup, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { SITE, pageHead, siteJsonLd } from "@/lib/seo";
import { renderAt } from "./helpers";

const pub = (f: string) => readFileSync(path.resolve(__dirname, "../../public", f), "utf8");

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("notrap_consent", "declined");
});
afterEach(() => cleanup());

describe("Content pages", () => {
  it.each([
    ["/privacy", /privacy policy/i],
    ["/terms", /terms of service/i],
    ["/contact", /contact us/i],
    ["/faq", /frequently asked questions/i],
  ])("renders %s with its heading and footer links", async (url, heading) => {
    await renderAt(url);
    expect(await screen.findByRole("heading", { level: 1, name: heading })).toBeInTheDocument();
    const footer = screen.getByRole("navigation", { name: /footer/i });
    for (const name of ["FAQ", "Privacy", "Terms", "Contact"]) {
      expect(footer).toHaveTextContent(name);
    }
  });

  it("shows the contact email and mobile number as links", async () => {
    await renderAt("/contact");
    expect(await screen.findByRole("link", { name: "notrap.in@gmail.com" })).toHaveAttribute(
      "href",
      "mailto:notrap.in@gmail.com",
    );
    expect(screen.getByRole("link", { name: "+91 93987 76311" })).toHaveAttribute(
      "href",
      "tel:+919398776311",
    );
  });

  it("lists every FAQ question as an expandable item", async () => {
    await renderAt("/faq");
    await screen.findByRole("heading", { level: 1 });
    expect(document.querySelectorAll("details").length).toBeGreaterThanOrEqual(8);
  });

  it("shows a branded 404 for unknown URLs", async () => {
    await renderAt("/definitely/not/a/page");
    expect(
      await screen.findByRole("heading", { name: /isn't part of the agreement/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /go home/i })).toHaveAttribute("href", "/");
  });
});

describe("SEO head helper", () => {
  it("builds title, description, canonical, Open Graph and Twitter tags", () => {
    const h = pageHead({ title: "FAQ — NoTrap", description: "Answers.", path: "/faq" });
    const meta = (k: string) => h.meta.find((m: any) => m.name === k || m.property === k) as any;
    expect(h.meta.some((m: any) => m.title === "FAQ — NoTrap")).toBe(true);
    expect(meta("description").content).toBe("Answers.");
    expect(meta("og:url").content).toBe("https://notrap.in/faq");
    expect(meta("og:image").content).toBe("https://notrap.in/og-image.png");
    expect(meta("twitter:image").content).toBe("https://notrap.in/og-image.png");
    expect(h.links).toEqual([{ rel: "canonical", href: "https://notrap.in/faq" }]);
  });

  it("keeps the home canonical free of a trailing slash and marks private pages noindex", () => {
    expect(pageHead({ title: "t", description: "d", path: "/" }).links[0]).toEqual({
      rel: "canonical",
      href: "https://notrap.in",
    });
    const priv = pageHead({ title: "t", description: "d", path: "/provider", noindex: true });
    expect(priv.links).toEqual([]);
    expect(priv.meta).toContainEqual({ name: "robots", content: "noindex, nofollow" });
  });

  it("describes NoTrap as an Organization and WebSite on notrap.in", () => {
    const g = siteJsonLd()["@graph"];
    expect(g.map((n) => n["@type"])).toEqual(["Organization", "WebSite"]);
    for (const n of g) {
      expect(n.name).toBe("NoTrap");
      expect(n.url).toBe("https://notrap.in");
    }
  });

  it("uses notrap.in as the site identity", () => {
    expect(SITE.url).toBe("https://notrap.in");
    expect(SITE.name).toBe("NoTrap");
  });
});

describe("Static SEO files", () => {
  const sitemap = pub("sitemap.xml");
  const robots = pub("robots.txt");

  it("sitemap lists the public pages only", () => {
    for (const p of ["", "/faq", "/privacy", "/terms", "/contact"]) {
      expect(sitemap).toContain(`<loc>https://notrap.in${p}</loc>`);
    }
    for (const p of [
      "/provider",
      "/client",
      "/agreement",
      "/auth/reset-password",
      "/auth/forgot-password",
      "/auth/signin",
      "/auth/signup",
      "/projects",
    ]) {
      expect(sitemap).not.toContain(`https://notrap.in${p}<`);
    }
  });

  it("robots.txt points at the sitemap and hides private areas", () => {
    expect(robots).toContain("Sitemap: https://notrap.in/sitemap.xml");
    for (const p of ["/provider", "/client", "/agreement/", "/auth/reset-password"])
      expect(robots).toContain(`Disallow: ${p}`);
  });

  it("manifest has the icons the app needs", () => {
    const m = JSON.parse(pub("manifest.webmanifest"));
    expect(m.name).toBe("NoTrap");
    expect(m.icons.map((i: any) => i.sizes)).toEqual(
      expect.arrayContaining(["192x192", "512x512"]),
    );
  });
});
