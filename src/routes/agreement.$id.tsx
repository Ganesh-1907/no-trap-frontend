import { createFileRoute, redirect } from "@tanstack/react-router";

// Old address, kept so bookmarks and emails keep working.
export const Route = createFileRoute("/agreement/$id")({
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/projects/$id/agreement", params: { id: params.id }, replace: true });
  },
});
