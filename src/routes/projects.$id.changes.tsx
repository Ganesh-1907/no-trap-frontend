import { createFileRoute } from "@tanstack/react-router";
import { ChangeRequestsTab } from "@/components/change-requests-tab";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/projects/$id/changes")({
  head: () =>
    pageHead({
      title: "Change Requests — NoTrap",
      description: "Change requests for one project.",
      path: "/projects",
      noindex: true,
    }),
  component: ChangeRequestsTab,
});
