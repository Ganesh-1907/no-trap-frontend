import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage, Mail, Phone } from "@/components/legal";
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
  { label: "Email", value: <Mail to={SITE.email} /> },
  { label: "Mobile", value: <Phone /> },
];

function Contact() {
  return (
    <LegalPage title="Contact us" intro="Email is the fastest way to reach a person. We reply within two working days.">
      <dl className="divide-y divide-border border-y border-border">
        {CHANNELS.map((c) => (
          <div key={c.label} className="flex flex-col gap-1 py-4 sm:flex-row sm:items-baseline sm:justify-between">
            <dt className="text-foreground">{c.label}</dt>
            <dd>{c.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-8 max-w-[68ch] leading-relaxed text-foreground/85">
        Write to us about your account or an agreement, privacy requests (access, correction, erasure), legal and terms questions, or anything else.
      </p>
      <p className="mt-4 max-w-[68ch] leading-relaxed text-foreground/85">
        Looking for quick answers first? The <Link to="/faq" className="font-semibold text-provider underline underline-offset-2">FAQ</Link> covers accounts, invitations, change requests and signing.
      </p>
    </LegalPage>
  );
}
