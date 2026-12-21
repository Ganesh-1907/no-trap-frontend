import { createFileRoute } from "@tanstack/react-router";
import { AgreementTab } from "@/components/agreement-tab";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/projects/$id/agreement")({
  head: () =>
    pageHead({
      title: "Agreement — NoTrap",
      description: "Agreement for one project.",
      path: "/projects",
      noindex: true,
    }),
  component: AgreementTab,
});
