import { createFileRoute } from "@tanstack/react-router";
import { ChatTab } from "@/components/chat-tab";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/projects/$id/chat")({
  head: () =>
    pageHead({
      title: "Chat — NoTrap",
      description: "Chat for one project.",
      path: "/projects",
      noindex: true,
    }),
  component: ChatTab,
});
