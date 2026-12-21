import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage, Mail } from "@/components/legal";
import { SITE, pageHead } from "@/lib/seo";

export const Route = createFileRoute("/contact")({
  head: () =>
    pageHead({
      title: "Contact — NoTrap",
      description: "How to reach NoTrap for support, privacy requests, legal questions or general enquiries.",
      path: "/contact",
    }),
  component: Contact,
});

const CHANNELS = [
  { label: "Help with your account or an agreement", to: SITE.emails.support },
  { label: "Privacy requests: access, correction, erasure", to: SITE.emails.privacy },
  { label: "Legal and terms questions", to: SITE.emails.legal },
  { label: "Everything else", to: SITE.emails.hello },
];

function Contact() {
  return (
    <LegalPage title="Contact us" intro="Email is the fastest way to reach a person. We reply within two working days.">
      <dl className="divide-y divide-border border-y border-border">
        {CHANNELS.map((c) => (
          <div key={c.to} className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:justify-between">
            <dt className="text-foreground">{c.label}</dt>
            <dd>
              <Mail to={c.to} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-8 max-w-[68ch] leading-relaxed text-foreground/85">
        Looking for quick answers first? The <Link to="/faq" className="font-semibold text-provider underline underline-offset-2">FAQ</Link> covers accounts, invitations, change requests and signing.
      </p>
    </LegalPage>
  );
}
