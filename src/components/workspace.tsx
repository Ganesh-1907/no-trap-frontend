import { Link, type LinkProps } from "@tanstack/react-router";
import { type ReactNode } from "react";
import { SiteShell } from "@/components/site";
import { BreadcrumbBar } from "@/components/page-breadcrumbs";
import type { Agreement, Party } from "@/lib/agreements";

/** Where an agreement is in the review cycle, and whose turn it is. */
export type Phase = {
  label: string;
  /** Who has to act next (null = nobody: finished or cancelled). */
  waitingOn: Party | null;
  tone: "neutral" | "warn" | "danger" | "good" | "info";
};

export function phaseOf(a: Agreement): Phase {
  const s = String(a?.status || "").toLowerCase();
  switch (s) {
    case "draft":
      return { label: "Draft", waitingOn: "provider", tone: "neutral" };
    case "waiting for client":
    case "waiting_for_client":
      return { label: "Awaiting client acceptance", waitingOn: "client", tone: "warn" };
    case "approved":
      return { label: "Approved by both", waitingOn: null, tone: "good" };
    case "cancelled":
      return { label: "Cancelled", waitingOn: null, tone: "neutral" };
    case "accepted":
      if (a.clientApprovedAt)
        return { label: "Ready to countersign", waitingOn: "provider", tone: "info" };
      if (a.changesCount > 0)
        return { label: "Changes requested", waitingOn: "provider", tone: "danger" };
      if (a.pendingCount > 0)
        return { label: "Client reviewing", waitingOn: "client", tone: "warn" };
      return { label: "Awaiting client sign-off", waitingOn: "client", tone: "warn" };
    default:
      return { label: a?.status || "Draft", waitingOn: null, tone: "neutral" };
  }
}

const toneClass: Record<Phase["tone"], string> = {
  neutral: "bg-muted text-muted-foreground",
  warn: "bg-warning/20 text-foreground",
  danger: "bg-destructive/10 text-destructive",
  good: "bg-success/15 text-success",
  info: "bg-provider-soft text-provider",
};

export function PhaseBadge({ a }: { a: Agreement }) {
  const p = phaseOf(a);
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${toneClass[p.tone]}`}>
      {p.label}
    </span>
  );
}

const accent = {
  provider: {
    solid: "bg-provider text-background",
    soft: "bg-provider-soft text-provider",
    text: "text-provider",
  },
  client: {
    solid: "bg-client text-background",
    soft: "bg-client-soft text-client",
    text: "text-client",
  },
} as const;

export const otherSide = (s: Party): Party => (s === "provider" ? "client" : "provider");

/** Small action button used in page headers (primary = filled). */
export function ActionLink({
  to,
  primary,
  side,
  children,
}: {
  to: NonNullable<LinkProps["to"]>;
  primary?: boolean;
  side: Party;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-black transition ${
        primary
          ? `${accent[side].solid} shadow-sm hover:opacity-90`
          : "border border-border bg-card text-foreground hover:border-primary"
      }`}
    >
      {children}
    </Link>
  );
}

/* ───────────────────────────── Directory pages (clients / providers) ───────────────────────────── */

/** Page shell for the directory pages ("My clients", "My providers"): breadcrumb, title, actions, then the list. */
export function DirectoryPage({
  title,
  subtitle,
  actions,
  children,
  aside,
}: {
  title: string;
  subtitle: string;
  actions?: ReactNode;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <SiteShell workspace>
      <BreadcrumbBar
        items={[
          { label: "Projects", to: "/projects" },
          { label: title },
        ]}
      />
      <section className="mx-auto w-full px-4 py-8 sm:px-8 sm:py-10 lg:px-10">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <h1 className="font-display text-3xl text-foreground sm:text-4xl">{title}</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{subtitle}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        </div>
        {aside ? (
          <div className="mt-6 grid items-start gap-6 lg:grid-cols-12">
            <div className="min-w-0 space-y-3 lg:col-span-8 xl:col-span-8 2xl:col-span-9">
              {children}
            </div>
            <div className="min-w-0 lg:col-span-4 xl:col-span-4 2xl:col-span-3">{aside}</div>
          </div>
        ) : (
          <div className="mt-6 min-w-0 space-y-3">{children}</div>
        )}
      </section>
    </SiteShell>
  );
}

