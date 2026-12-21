import { useState } from "react";
import { ChangeRequestsPanel } from "@/components/change-requests-panel";
import { useProject } from "@/components/project-shell";
import { openChangeRequestCount, useSessionUser, type ChangeRequest } from "@/lib/agreements";

/**
 * The Change Requests tab: post-approval changes in their own place in the project rail instead of buried inside
 * the Agreement accordion. The panel keeps its own permissions; this page only supplies the project context.
 */
export function ChangeRequestsTab() {
  const { project, canViewFinancials } = useProject();
  const { user, ready } = useSessionUser();
  const [open, setOpen] = useState(project.openCrCount ?? 0);

  if (!ready) {
    return <p className="p-10 text-center text-muted-foreground">Loading…</p>;
  }
  if (!user) {
    return (
      <p className="p-10 text-center text-muted-foreground">Sign in to view change requests.</p>
    );
  }

  return (
    <section className="w-full" aria-labelledby="changes-tab-heading">
      <div className="rounded-lg border border-app-line bg-app-surface">
        <div className="border-b border-app-line px-4 py-4 sm:px-6">
          <h2 id="changes-tab-heading" className="app-h2 font-display">
            Change Requests{open > 0 ? ` (${open} open)` : ""}
          </h2>
          <p className="app-text-sm app-muted mt-1">
            Changes raised after the agreement is approved. Both sides can see the history and
            decisions here.
          </p>
        </div>
        <div className="px-4 py-5 sm:px-6">
          <ChangeRequestsPanel
            agreementId={project.id}
            meId={user.id}
            myRole={project.myRole ?? "viewer"}
            canViewFinancials={canViewFinancials}
            agreementStatus={project.status}
            currency={project.currency ?? "USD"}
            onLoaded={(rows: ChangeRequest[]) => setOpen(openChangeRequestCount(rows))}
          />
        </div>
      </div>
    </section>
  );
}
