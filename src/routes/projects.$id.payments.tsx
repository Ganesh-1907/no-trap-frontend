import { createFileRoute } from "@tanstack/react-router";
import { PaymentsTab } from "@/components/payments-panel";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/projects/$id/payments")({
  head: () =>
    pageHead({
      title: "Payments — NoTrap",
      description: "Payments recorded for one project.",
      path: "/projects",
      noindex: true,
    }),
  component: PaymentsTab,
});
