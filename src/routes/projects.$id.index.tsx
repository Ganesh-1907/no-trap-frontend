import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ProjectTabLink,
  useProject,
  PROJECT_TABS,
  type ProjectTab,
} from "@/components/project-shell";
import { phaseOf } from "@/components/workspace";
import { listChangeRequests, listProjectMembers, type ChangeRequest } from "@/lib/agreements";
import { listScopes } from "@/lib/projects";

export const Route = createFileRoute("/projects/$id/")({
  component: Overview,
});

const QUICK_LINKS: { tab: ProjectTab; hint: string }[] = [
  { tab: "agreement", hint: "Review and sign off" },
  { tab: "scope", hint: "What is being built" },
  { tab: "documents", hint: "Files shared on the project" },
  { tab: "team", hint: "Add people and designations" },
  { tab: "chat", hint: "Group and one-to-one" },
];

const tabLabel = (tab: ProjectTab) => PROJECT_TABS.find((t) => t.key === tab)?.label ?? tab;

type Counts = {
  people: number | null;
  scopes: number | null;
  changeRequests: ChangeRequest[] | null;
};

function Stat({ label, value, caption }: { label: string; value: string; caption?: string }) {
  return (
    <div className="app-card">
      <dt className="app-text-sm app-muted">{label}</dt>
      <dd className="app-h2 font-display mt-1">{value}</dd>
      {caption ? <dd className="app-text-sm app-muted mt-1">{caption}</dd> : null}
    </div>
  );
}

/** The project's landing tab: where it stands, who is on it, how much is scoped, and what changed lately. */
function Overview() {
  const { project } = useProject();
  const [counts, setCounts] = useState<Counts | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Each count is independent: a tab the person cannot read shows a dash instead of blanking the page.
    void Promise.allSettled([
      listProjectMembers(project.id),
      listScopes(project.id),
      listChangeRequests(project.id),
    ]).then(([members, scopes, crs]) => {
      if (cancelled) return;
      setCounts({
        people: members.status === "fulfilled" ? members.value.length : null,
        scopes: scopes.status === "fulfilled" ? scopes.value.length : null,
        changeRequests: crs.status === "fulfilled" ? crs.value : null,
      });
    });
    return () => {
      cancelled = true;
    };
  }, [project.id]);

  const shown = (n: number | null | undefined) =>
    counts === null ? "…" : n == null ? "—" : String(n);
  const recent = [...(counts?.changeRequests ?? [])]
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 5);

  return (
    <div className="space-y-6">
      <dl className="grid gap-4 sm:grid-cols-3">
        <Stat label="Status" value={phaseOf(project).label} />
        <Stat label="People" value={shown(counts?.people)} />
        <Stat
          label="Scope sections"
          value={shown(counts?.scopes)}
          caption="Written on the Scope of Work tab"
        />
      </dl>

      <section aria-labelledby="recent-changes" className="app-card">
        <h2 id="recent-changes" className="app-h3 font-display">
          Recent change requests
        </h2>
        {counts === null ? (
          <div
            role="status"
            aria-busy="true"
            aria-label="Loading change requests…"
            className="app-skeleton mt-3 h-5 w-2/3"
          />
        ) : counts.changeRequests === null ? (
          <p className="app-muted mt-3">Change requests could not be loaded.</p>
        ) : recent.length === 0 ? (
          <p className="app-muted mt-3">No change requests yet.</p>
        ) : (
          <ul className="mt-3 divide-y divide-app-line">
            {recent.map((cr) => (
              <li
                key={cr.id}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2"
              >
                <span className="min-w-0 break-words">
                  <span className="app-text-sm app-muted mr-2 font-mono">{cr.displayId}</span>
                  {cr.title}
                </span>
                <span className="app-text-sm app-muted">{cr.status}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="quick-links" className="app-card">
        <h2 id="quick-links" className="app-h3 font-display">
          Quick links
        </h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {QUICK_LINKS.map(({ tab, hint }) => (
            <li key={tab}>
              <ProjectTabLink
                projectId={project.id}
                tab={tab}
                className="flex min-h-11 flex-col justify-center rounded-md border border-app-line px-4 py-2 transition hover:border-app-accent"
              >
                <span className="font-semibold text-app-accent-ink">{tabLabel(tab)}</span>
                <span className="app-text-sm app-muted">{hint}</span>
              </ProjectTabLink>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
