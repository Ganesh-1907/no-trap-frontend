import { createFileRoute, redirect } from "@tanstack/react-router";

// Old address, kept so bookmarks and emails keep working.
export const Route = createFileRoute("/provider_/new")({
  beforeLoad: () => {
    throw redirect({ to: "/projects/new", replace: true });
  },
});
