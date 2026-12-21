import { createFileRoute, redirect } from "@tanstack/react-router";

// Old address, kept so bookmarks and emails keep working: the agreement is now a tab of its project.
export const Route = createFileRoute("/agreements/$id/view")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/projects/$id/agreement", params: { id: params.id }, replace: true });
  },
});
