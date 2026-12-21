import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";

const KEY = "notrap_consent";
type Choice = "accepted" | "declined";

/** Plausible: cookieless, no personal data. Only ever loaded in production builds, and only after the visitor accepts. */
const ANALYTICS_DOMAIN = (import.meta.env["VITE_ANALYTICS_DOMAIN"] as string | undefined) ?? "notrap.co";
const ANALYTICS_SRC = (import.meta.env["VITE_ANALYTICS_SRC"] as string | undefined) ?? "https://plausible.io/js/script.js";

function read(): Choice | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "accepted" || v === "declined" ? v : null;
  } catch {
    return null;
  }
}

function loadAnalytics() {
  if (!import.meta.env.PROD || document.querySelector("script[data-notrap-analytics]")) return;
  const s = document.createElement("script");
  s.defer = true;
  s.src = ANALYTICS_SRC;
  s.dataset["domain"] = ANALYTICS_DOMAIN;
  s.dataset["notrapAnalytics"] = "1";
  document.head.appendChild(s);
}

/** Cookie notice + consent-gated analytics. "Cookie settings" in the footer reopens it. */
export function ConsentManager() {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<Choice | null>(null);

  useEffect(() => {
    const saved = read();
    setChoice(saved);
    setOpen(saved === null);
    if (saved === "accepted") loadAnalytics();
    const reopen = () => setOpen(true);
    window.addEventListener("notrap:cookie-settings", reopen);
    return () => window.removeEventListener("notrap:cookie-settings", reopen);
  }, []);

  const decide = useCallback((c: Choice) => {
    try {
      localStorage.setItem(KEY, c);
    } catch {
      // storage blocked: the choice just won't persist
    }
    setChoice(c);
    setOpen(false);
    if (c === "accepted") loadAnalytics();
  }, []);

  if (!open) return null;

  return (
    <section
      role="region"
      aria-label="Cookie preferences"
      className="fixed inset-x-3 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-[60] mx-auto max-w-xl rounded-2xl border border-border bg-card p-5 shadow-[0_18px_40px_-18px_rgba(15,27,61,0.45)] sm:bottom-4 sm:left-4 sm:right-auto sm:mx-0"
    >
      <h2 className="font-display text-lg text-foreground">Cookies and privacy</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        NoTrap uses essential storage to keep you signed in. With your permission we also use privacy-friendly analytics to see which pages help people. No advertising, no selling data.{" "}
        <Link to="/privacy" className="font-semibold text-foreground underline underline-offset-2">
          Read the privacy policy
        </Link>
        .
      </p>
      {choice && (
        <p className="mt-2 text-xs text-muted-foreground">
          Current choice: {choice === "accepted" ? "analytics on" : "essential only"}.
        </p>
      )}
      <div className="mt-4 flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() => decide("accepted")}
          className="rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-background transition hover:opacity-90"
        >
          Accept analytics
        </button>
        <button
          type="button"
          onClick={() => decide("declined")}
          className="rounded-full border border-border bg-card px-5 py-2.5 text-sm font-bold text-foreground transition hover:border-primary"
        >
          Essential only
        </button>
      </div>
    </section>
  );
}
