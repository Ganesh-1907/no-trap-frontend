import { Link } from "@tanstack/react-router";
import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import {
  CreditCard,
  FileSignature,
  FolderOpen,
  GitPullRequest,
  LayoutDashboard,
  ListChecks,
  MessageSquare,
  Pencil,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { AppSplitShell, appBtnPrimary } from "@/components/app-shell";
import { PhaseBadge } from "@/components/workspace";
import type { Agreement } from "@/lib/agreements";
import { roleBadgeLabel } from "@/lib/projects";
import { loadScopeEditor } from "@/lib/scope-editor-chunk";

export type ProjectTab =
  | "overview"
  | "agreement"
  | "changes"
  | "scope"
  | "documents"
  | "commercials"
  | "payments"
  | "team"
  | "chat";

export const PROJECT_TABS: {
  key: ProjectTab;
  label: string;
  icon: LucideIcon;
  financialOnly?: boolean;
}[] = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "agreement", label: "Agreement", icon: FileSignature },
  { key: "changes", label: "Change Requests", icon: GitPullRequest },
  { key: "scope", label: "Scope of Work", icon: ListChecks },
  { key: "documents", label: "Documents", icon: FolderOpen },
  { key: "commercials", label: "Commercials", icon: Wallet, financialOnly: true },
  { key: "payments", label: "Payments", icon: CreditCard, financialOnly: true },
  { key: "team", label: "Team", icon: Users },
  { key: "chat", label: "Chat", icon: MessageSquare },
];

/** What the project layout route hands to the tab routes below it, so each tab does not fetch the project again. */
export type ProjectContextValue = {
  project: Agreement;
  /** Reload the project after a change (status, members, commercials). */
  refresh: () => Promise<void>;
  canViewFinancials: boolean;
};

const ProjectContext = createContext<ProjectContextValue | null>(null);
export const ProjectProvider = ProjectContext.Provider;

export function useProject(): ProjectContextValue {
  const value = useContext(ProjectContext);
  if (!value) throw new Error("useProject must be used inside the project layout");
  return value;
}

/** Which tab a pathname like `/projects/NT0000001/team` is on (the overview when there is no tab segment). */
export function tabFromPath(pathname: string): ProjectTab {
  const segment = pathname.split("/").filter(Boolean)[2];
  return PROJECT_TABS.find((t) => t.key === segment)?.key ?? "overview";
}

/** The one place the tab links are built. */
export function ProjectTabLink({
  projectId,
  tab,
  active = false,
  className,
  prefetch,
  children,
}: {
  projectId: string;
  tab: ProjectTab;
  active?: boolean;
  /** Called when the link is hovered, focused or touched, to warm up what the tab needs. */
  prefetch?: (() => void) | undefined;
  /** Replaces the left-rail styling, for links used outside the rail. */
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={tab === "overview" ? "/projects/$id" : `/projects/$id/${tab}`}
      params={{ id: projectId }}
      aria-current={active ? "page" : undefined}
      // The router marks a link current by path prefix, which would flag Overview (/projects/ID) on every tab.
      activeOptions={{ exact: true }}
      onPointerEnter={prefetch}
      onFocus={prefetch}
      onTouchStart={prefetch}
      className={
        className ??
        `flex min-h-10 shrink-0 items-center gap-2 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors ${
          active
            ? "bg-app-accent-soft text-app-accent-ink"
            : "text-app-muted hover:bg-app-accent-soft/60 hover:text-app-ink"
        }`
      }
    >
      {children}
    </Link>
  );
}

/** The editor code is large; start fetching it before the Scope tab is opened. A failure here is not an error. */
const prefetchScopeEditor = () => {
  void loadScopeEditor().catch(() => {});
};

/**
 * The tabbed frame around one project, full width and height: a left rail of sections from 768px up (a horizontal
 * tab bar below that), and beside it the title, status, id, "You are: ..." and the active tab's content.
 */
export function ProjectShell({
  project,
  tab,
  children,
}: {
  project: Agreement;
  tab: ProjectTab;
  children: ReactNode;
}) {
  // On a phone the tab bar scrolls sideways: bring the current tab into view (without moving the page).
  const railRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const rail = railRef.current;
    const current = rail?.querySelector<HTMLElement>('[aria-current="page"]');
    if (rail && current && rail.scrollWidth > rail.clientWidth) {
      const offset = current.getBoundingClientRect().left - rail.getBoundingClientRect().left;
      rail.scrollLeft += offset - (rail.clientWidth - current.offsetWidth) / 2;
    }
  }, [tab]);
  // In a real browser, fetch the editor code once the page is idle (no-op where idle callbacks do not exist).
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.requestIdleCallback !== "function") return;
    const id = window.requestIdleCallback(prefetchScopeEditor, { timeout: 4000 });
    return () => window.cancelIdleCallback?.(id);
  }, []);
  const showFinancials =
    project.myRole === "owner" || project.myRole === "client" || project.canViewFinancials === true;
  const tabs = PROJECT_TABS.filter((t) => !t.financialOnly || showFinancials);
  /** The provider can edit until the client signs off; Team and Payments stay self-service after that. */
  const canEditProject =
    project.myRole === "owner" &&
    (project.status === "Draft" ||
      project.status === "Waiting for client" ||
      (project.status === "Accepted" && !project.clientApprovedAt));
  const showEdit = canEditProject && tab !== "team" && tab !== "payments";
  const rail = (
    <nav
      ref={railRef}
      aria-label="Project sections"
      className="app-tabs flex gap-1 overflow-x-auto p-2 md:flex-col md:overflow-visible md:p-4"
    >
      {tabs.map(({ key, label, icon: Icon }) => (
        <ProjectTabLink
          key={key}
          projectId={project.id}
          tab={key}
          active={key === tab}
          prefetch={key === "scope" ? prefetchScopeEditor : undefined}
        >
          <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {label}
        </ProjectTabLink>
      ))}
    </nav>
  );
  return (
    <AppSplitShell rail={rail}>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h1 className="app-h1 font-display break-words">{project.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <PhaseBadge a={project} />
            <span className="app-text-sm app-muted font-mono">{project.id}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {showEdit ? (
            <Link to="/agreements/$id/edit" params={{ id: project.id }} className={appBtnPrimary}>
              <Pencil className="h-4 w-4" aria-hidden="true" /> Edit
            </Link>
          ) : null}
          {project.myRole ? (
            <p className="app-text-sm rounded-full border border-app-line bg-app-canvas px-3 py-1 text-app-ink">
              You are:{" "}
              <strong className="font-semibold">
                {roleBadgeLabel(project.myRole, project.myDesignation)}
              </strong>
            </p>
          ) : null}
        </div>
      </header>
      <div className="min-w-0">{children}</div>
    </AppSplitShell>
  );
}
