import { createFileRoute } from "@tanstack/react-router";
import { DocumentsTab } from "@/components/documents-tab";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/projects/$id/documents")({
  head: () =>
    pageHead({
      title: "Documents — NoTrap",
      description: "Documents for one project.",
      path: "/projects",
      noindex: true,
    }),
  component: () => <DocumentsTab readOnly />,
});
