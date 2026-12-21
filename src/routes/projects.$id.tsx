import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { useMemo } from "react";
import { AppShell, AppSkeleton, appBtnPrimary } from "@/components/app-shell";
import { ProjectProvider, ProjectShell, tabFromPath } from "@/components/project-shell";
import { AuthRequired } from "@/components/site";
import { useAgreement, useSessionUser } from "@/lib/agreements";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/projects/$id")({
  head: () =>
    pageHead({
      title: "Project — NoTrap",
      description: "Agreement, scope of work, documents, team and chat for one project.",
      path: "/projects",
      noindex: true,
    }),
  component: ProjectLayout,
});

/** Loads the project once, frames it with the tab shell, and renders the active tab below. */
function ProjectLayout() {
  const { id } = Route.useParams();
  const { user, ready: sessionReady } = useSessionUser();
  const { agreement, canViewFinancials, ready, error, refresh } = useAgreement(id);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Hooks run before the early returns below; the value only changes when the project does.
  const value = useMemo(
    () => (agreement ? { project: agreement, refresh, canViewFinancials } : null),
    [agreement, refresh, canViewFinancials],
  );

  if (!sessionReady || !ready) {
    return (
      <AppShell>
        <AppSkeleton kind="project" label="Loading project…" />
      </AppShell>
    );
  }
  if (!user) return <AuthRequired />;
  if (!agreement || !value) {
    return (
      <AppShell
        width="narrow"
        title="Project not found"
        description={error ?? "This project isn't on your account."}
      >
        <Link to="/projects" className={appBtnPrimary}>
          Back to projects
        </Link>
      </AppShell>
    );
  }

  return (
    <ProjectProvider value={value}>
      <ProjectShell project={agreement} tab={tabFromPath(pathname)}>
        <Outlet />
      </ProjectShell>
    </ProjectProvider>
  );
}
