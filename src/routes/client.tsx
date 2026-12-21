import { createFileRoute, redirect } from "@tanstack/react-router";

// The old client dashboard: every account now starts on the projects list.
export const Route = createFileRoute("/client")({
  beforeLoad: () => {
    throw redirect({ to: "/projects", replace: true });
  },
});
