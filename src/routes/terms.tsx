import { createFileRoute, Link } from "@tanstack/react-router";
import { H2, LegalPage, Mail, P, UL } from "@/components/legal";
import { SITE, pageHead } from "@/lib/seo";

export const Route = createFileRoute("/terms")({
  head: () =>
    pageHead({
      title: "Terms of service — NoTrap",
      description: "The rules for using NoTrap: accounts, agreements, acceptable use, liability and how to contact us.",
      path: "/terms",
    }),
  component: Terms,
});

function Terms() {
  return (
    <LegalPage
      title="Terms of service"
      intro="These terms govern your use of NoTrap, operated by NoTrap (“we”, “us”). By creating an account or using the service you agree to them."
    >
      <H2>The service</H2>
      <P>
        NoTrap lets a service provider and a client keep a shared record of an agreement: documents, voice records and scope of work, with approvals, change requests and sign-off from both sides. NoTrap is a software tool. We are not a party to your agreements and we do not provide legal advice.
      </P>

      <H2>Your account</H2>
      <UL
        items={[
          "You must be 18 or over and give accurate details.",
          "Keep your password secret. You are responsible for activity under your account.",
          "One account can act as a provider on some agreements and as a client on others.",
          "Tell us at once if you think your account has been accessed without permission.",
        ]}
      />

      <H2>Agreements and signatures</H2>
      <P>
        When both parties approve an agreement inside NoTrap, NoTrap records who approved what and when. Whether that record is enough to be legally binding depends on your jurisdiction and the type of contract. If you need a formally executed contract, get legal advice and use NoTrap alongside it.
      </P>

      <H2>Your content</H2>
      <P>
        You keep ownership of everything you upload. You give us the limited right to store, process and show it to the other party on the agreement so that the service works. You promise you have the right to upload it and that it does not break the law or anyone&apos;s rights.
      </P>

      <H2>Acceptable use</H2>
      <UL
        items={[
          "Do not upload unlawful, harmful, infringing or malicious content.",
          "Do not try to access other people's agreements or break the security of the service.",
          "Do not use NoTrap to send spam or to harass anyone.",
          "Do not overload the service or use it in a way that could damage it.",
        ]}
      />

      <H2>Availability and changes</H2>
      <P>
        We work to keep NoTrap available but do not promise it will be uninterrupted or error-free. We may improve, change or retire features, and we will give reasonable notice of changes that significantly affect you.
      </P>

      <H2>Ending your use</H2>
      <P>
        You can stop using NoTrap at any time. We may suspend or close accounts that break these terms. Sent and approved agreements are kept as a shared record for both parties unless the law or both parties require otherwise.
      </P>

      <H2>Disclaimers and liability</H2>
      <P>
        The service is provided “as is”. To the extent the law allows, we are not liable for indirect or consequential losses, lost profits, or disputes between you and the other party to an agreement. Our total liability for any claim is limited to the amount you paid us in the 12 months before the claim, or INR 5,000 if you paid nothing. Nothing here limits liability that cannot legally be limited.
      </P>

      <H2>Governing law</H2>
      <P>These terms are governed by the laws of India, and the courts of Bengaluru have jurisdiction, unless your local consumer law says otherwise.</P>

      <H2>Contact and changes</H2>
      <P>
        Questions about these terms: <Mail to={SITE.emails.legal} />. If we change these terms in a material way we will tell you by email before they apply. Our <Link to="/privacy" className="font-semibold text-provider underline underline-offset-2">privacy policy</Link> explains how we handle your data.
      </P>
    </LegalPage>
  );
}
