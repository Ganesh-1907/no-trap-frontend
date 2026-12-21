import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { LegalPage } from "@/components/legal";
import { SITE, pageHead } from "@/lib/seo";

const FAQS: { q: string; a: string }[] = [
  {
    q: "What is NoTrap?",
    a: "NoTrap is a shared workspace for an agreement between a service provider and a client. Documents, voice records and scope of work live in one record that both sides can see, approve or question before work continues.",
  },
  {
    q: "Do I have to choose between being a provider or a client?",
    a: "No. Every account can do both. You can be the provider on one agreement and the client on another, and switch views from your dashboard at any time.",
  },
  {
    q: "How does my client join?",
    a: "Add their email when you start a project. If they have no account they get an email invitation to create one with that address, and a code sent to the same inbox confirms it is them. If they already have an account, they are linked straight away and notified.",
  },
  {
    q: "What happens when my client wants a change?",
    a: "They flag the item with a note explaining what should change and send the request to you. You update or replace the item, add anything missing and resubmit. They review again. Items they already approved stay locked.",
  },
  {
    q: "What does signing mean in NoTrap?",
    a: "The client approves the agreement once every item is approved, then the provider countersigns. The final agreement shows both signatures with dates. For contracts that need a formally executed signature, use NoTrap alongside your legal process.",
  },
  {
    q: "Which files can I upload?",
    a: "PDF, Word and text documents, images, and audio for voice records, up to 100 MB each. Files are stored on our servers and opened through short-lived links.",
  },
  {
    q: "Can I remove an agreement?",
    a: "Providers can remove drafts and cancelled agreements, which also removes their uploaded files. Once an agreement has been sent and accepted it is kept as a shared record for both sides.",
  },
  {
    q: "Will anyone remind my client?",
    a: "Yes. When an agreement is waiting on the other side you can send a reminder email, once every 24 hours.",
  },
  {
    q: "Who can see my agreement?",
    a: "The service provider, the client, and any team members added to the project. Drafts are visible only to the provider until sent. Developers and viewers can see scope, documents and chat, but commercial terms and payments are visible only to the client and provider. Agreements are encrypted in transit but not end-to-end encrypted. NoTrap staff do not browse content; a small support team can access stored content only when strictly necessary to help, keep the service secure, or investigate abuse. See the privacy policy for details.",
  },
  {
    q: "What does it cost?",
    a: "NoTrap is free during early access. We will announce any paid plans well in advance.",
  },
];

export const Route = createFileRoute("/faq")({
  head: () =>
    pageHead({
      title: "FAQ — NoTrap",
      description:
        "Answers about accounts, inviting clients, change requests, signing, files and privacy on NoTrap.",
      path: "/faq",
      jsonLd: {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: FAQS.map((f) => ({
          "@type": "Question",
          name: f.q,
          acceptedAnswer: { "@type": "Answer", text: f.a },
        })),
      },
    }),
  component: Faq,
});

function Faq() {
  return (
    <LegalPage
      title="Frequently asked questions"
      intro="Short answers to what people ask before their first agreement."
    >
      <div className="divide-y divide-border border-y border-border">
        {FAQS.map((f) => (
          <details key={f.q} className="group py-1">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 py-3 font-display text-xl leading-snug text-foreground [&::-webkit-details-marker]:hidden">
              {f.q}
              <ChevronDown
                className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <p className="max-w-[68ch] pb-4 leading-relaxed text-foreground/85">{f.a}</p>
          </details>
        ))}
      </div>
      <p className="mt-8 max-w-[68ch] leading-relaxed text-foreground/85">
        Still stuck?{" "}
        <Link to="/contact" className="font-semibold text-provider underline underline-offset-2">
          Contact us
        </Link>{" "}
        at {SITE.emails.support}.
      </p>
    </LegalPage>
  );
}
