import { createFileRoute, Link } from "@tanstack/react-router";
import { AuthRequired, SiteShell } from "@/components/site";
import { ProjectWizard } from "@/components/new-project-steps";
import { useAgreement, useSessionUser } from "@/lib/agreements";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/agreements/$id/edit")({
  head: () =>
    pageHead({
      title: "Edit agreement — NoTrap",
      description: "Edit the project's details, commercial terms, documents, scope and team.",
      path: "/agreements",
      noindex: true,
    }),
  component: EditAgreement,
});

const btnPrimary =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs transition hover:bg-primary/90 disabled:opacity-50";

function EditAgreement() {
  const { id } = Route.useParams();
  const { user, ready: sessionReady } = useSessionUser();
  const { agreement: a, myRole, ready, error: loadError } = useAgreement(id);

  if (!sessionReady || !ready) {
    return (
      <SiteShell workspace>
        <p className="p-10 text-center text-muted-foreground">Loading…</p>
      </SiteShell>
    );
  }
  if (!user) return <AuthRequired role="provider" />;
  if (!a) {
    return (
      <SiteShell workspace>
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold text-foreground">Agreement not found</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {loadError ?? "This agreement isn't on your account."}
          </p>
          <Link to="/projects" className={`${btnPrimary} mt-6`}>
            Back to projects
          </Link>
        </div>
      </SiteShell>
    );
  }

  const editable =
    myRole === "owner" &&
    (a.status === "Draft" ||
      a.status === "Waiting for client" ||
      (a.status === "Accepted" && !a.clientApprovedAt));
  if (!editable) {
    return (
      <SiteShell workspace>
        <div className="mx-auto max-w-md px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-bold text-foreground">
            This agreement can't be edited
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {myRole === "owner"
              ? "It has already been signed off or cancelled."
              : "Only the service provider can edit an agreement."}
          </p>
          <Link to="/projects/$id/agreement" params={{ id: a.id }} className={`${btnPrimary} mt-6`}>
            View agreement
          </Link>
        </div>
      </SiteShell>
    );
  }

  return <ProjectWizard existing={{ ...a, myRole }} />;
}
