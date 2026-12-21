import { createFileRoute, redirect } from "@tanstack/react-router";

// Old address, kept so bookmarks and emails keep working. New projects start on /projects/new.
export const Route = createFileRoute("/agreements/add")({
  beforeLoad: () => {
    throw redirect({ to: "/projects/new", replace: true });
  },
});
