import { createFileRoute, redirect } from "@tanstack/react-router";

// The old provider dashboard: every account now starts on the projects list.
export const Route = createFileRoute("/provider")({
  beforeLoad: () => {
    throw redirect({ to: "/projects", replace: true });
  },
});
