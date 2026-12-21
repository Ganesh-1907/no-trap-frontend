import { createFileRoute } from "@tanstack/react-router";
import { CommercialsTab } from "@/components/commercials-tab";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/projects/$id/commercials")({
  head: () =>
    pageHead({
      title: "Commercial terms — NoTrap",
      description: "Commercial terms for one project.",
      path: "/projects",
      noindex: true,
    }),
  component: CommercialsTab,
});
