import { createFileRoute } from "@tanstack/react-router";
import { AppShell, AppSkeleton } from "@/components/app-shell";
import { ProjectWizard } from "@/components/new-project-steps";
import { AuthRequired } from "@/components/site";
import { useSessionUser } from "@/lib/agreements";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/projects/new")({
  head: () =>
    pageHead({
      title: "New project — NoTrap",
      description:
        "Start a project: basic details, commercial terms, documents, scope of work and team.",
      path: "/projects/new",
      noindex: true,
    }),
  component: NewProject,
});

/** The full-page project wizard; see `ProjectWizard`. */
function NewProject() {
  const { user, ready } = useSessionUser();
  if (!ready) {
    return (
      <AppShell width="narrow">
        <AppSkeleton kind="form" label="Loading…" />
      </AppShell>
    );
  }
  if (!user) return <AuthRequired />;
  return <ProjectWizard />;
}
