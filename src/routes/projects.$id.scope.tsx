import { createFileRoute } from "@tanstack/react-router";
import { ScopeTab } from "@/components/scope-tab";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/projects/$id/scope")({
  head: () =>
    pageHead({
      title: "Scope of Work — NoTrap",
      description: "Scope of Work for one project.",
      path: "/projects",
      noindex: true,
    }),
  component: () => <ScopeTab readOnly />,
});
