import { createFileRoute } from "@tanstack/react-router";
import { TeamTab } from "@/components/team-tab";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/projects/$id/team")({
  head: () =>
    pageHead({
      title: "Team — NoTrap",
      description: "Team for one project.",
      path: "/projects",
      noindex: true,
    }),
  component: TeamTab,
});
