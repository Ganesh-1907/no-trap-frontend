import { useProject } from "@/components/project-shell";
import { CommercialsPanel } from "@/components/commercials-panel";

/**
 * View-only tab for the commercial terms. The project shell only shows it to the provider and the client;
 * the guard here also covers opening the URL directly.
 */
export function CommercialsTab() {
  const { project, refresh, canViewFinancials } = useProject();

  if (!canViewFinancials) {
    return (
      <section className="w-full rounded-lg border border-app-line bg-app-surface p-6">
        <h2 className="app-h2 font-display">Commercials</h2>
        <p className="app-text-sm app-muted mt-2">
          Commercial terms are visible only to the client and the service provider.
        </p>
      </section>
    );
  }

  // Editing commercial terms happens on the Edit page while the client has not signed off.
  return (
    <section className="w-full" aria-label="Commercials">
      <div className="rounded-lg border border-app-line bg-app-surface">
        <div className="border-b border-app-line px-4 py-4 sm:px-6">
          <h2 className="app-h2 font-display">Commercial terms</h2>
          <p className="app-text-sm app-muted mt-1">
            The agreed price, billing method and payment terms for this project.
          </p>
        </div>
        <div className="px-4 py-5 sm:px-6">
          <CommercialsPanel agreement={project} canEdit={false} onSaved={refresh} />
        </div>
      </div>
    </section>
  );
}
