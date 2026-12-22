import { createFileRoute, Link } from "@tanstack/react-router";
import { H2, LegalPage, Mail, P, UL } from "@/components/legal";
import { SITE, pageHead } from "@/lib/seo";

export const Route = createFileRoute("/privacy")({
  head: () =>
    pageHead({
      title: "Privacy policy — NoTrap",
      description:
        "What personal data NoTrap collects, why, who sees it, how long we keep it and how to exercise your rights.",
      path: "/privacy",
    }),
  component: Privacy,
});

function Privacy() {
  return (
    <LegalPage
      title="Privacy policy"
      intro="NoTrap helps service providers and their clients keep one shared record of an agreement. This page explains what personal data we handle to do that, in plain language."
    >
      <H2>What we collect</H2>
      <UL
        items={[
          <>
            <b>Account details:</b> your name, email address, password (stored only as a salted
            hash), and optionally your phone number and business name.
          </>,
          <>
            <b>Agreement content:</b> the titles, documents, images, voice recordings and notes you
            or the other party add to an agreement, and the approval and signature history.
          </>,
          <>
            <b>Technical data:</b> IP address and browser or device type when you sign in, used to
            keep sessions secure and to investigate abuse.
          </>,
          <>
            <b>Emails we send:</b> verification codes, invitations, reminders and agreement updates.
            We keep a record that they were sent.
          </>,
        ]}
      />

      <H2>How we use it</H2>
      <UL
        items={[
          "To run the service: create your account, store agreements and files, and show each party the same record.",
          "To email you the one-time codes and agreement updates you need to take part.",
          "To keep the service secure, prevent fraud and fix problems.",
          "To improve NoTrap, using usage statistics only if you accept analytics cookies.",
        ]}
      />
      <P>
        We do not sell your personal data and we do not use your agreement content for advertising.
      </P>

      <H2>Who can see your agreements</H2>
      <P>
        An agreement is visible to the service provider, the client, and any team members added to
        the project. Draft agreements are visible only to the provider until they are sent.
        Developers and viewers added to a project can see its scope, documents and chat, but not its
        commercial terms or payments; those are visible only to the client and the service provider.
        Files are served through short-lived private links.
      </P>
      <P>
        Agreements are stored on our servers and are not end-to-end encrypted. NoTrap staff do not
        browse agreement content. A small number of authorized staff can access stored content only
        when strictly necessary to provide support you ask for, keep the service secure, or
        investigate abuse. Access is limited to what the task needs.
      </P>

      <H2>Service providers we rely on</H2>
      <UL
        items={[
          "Cloud hosting and a managed database to run the application.",
          "Cloudflare R2 to store uploaded files and voice recordings.",
          "An email delivery provider to send verification codes and notifications.",
          "If you accept analytics: Google Analytics, loaded through Google Tag Manager, and Plausible, to measure how the site is used.",
        ]}
      />
      <P>
        These providers process data only on our instructions and under confidentiality commitments.
      </P>

      <H2>Cookies and local storage</H2>
      <P>
        NoTrap uses your browser's local storage to keep you signed in and to remember your
        last-used view. These are essential and do not need consent. Analytics runs only if you
        choose &quot;Accept analytics&quot; in the cookie banner. Google Analytics then sets cookies
        whose names start with &quot;_ga&quot; and receives details such as the pages you visit,
        your device type and your approximate location. You can change your choice any
        time with &quot;Cookie settings&quot; in the footer.
      </P>

      <H2>How long we keep data</H2>
      <P>
        We keep your account and agreements while your account is active. Drafts and cancelled
        agreements can be removed by the provider at any time, which also removes their uploaded
        files. If you ask us to close your account we erase your personal data within 30 days,
        except records we must keep by law.
      </P>

      <H2>Your rights</H2>
      <P>
        You can ask us to access, correct, export or erase your personal data, to restrict or object
        to how we use it, and to withdraw consent at any time. Email{" "}
        <Mail to={SITE.email} /> and we will respond within 30 days. You can also complain
        to your local data-protection authority.
      </P>

      <H2>Children</H2>
      <P>NoTrap is for people aged 18 and over. We do not knowingly collect data from children.</P>

      <H2>Changes to this policy</H2>
      <P>
        If we make a material change we will update the date above and notify account holders by
        email. Questions? See our{" "}
        <Link to="/contact" className="font-semibold text-provider underline underline-offset-2">
          contact page
        </Link>
        .
      </P>
    </LegalPage>
  );
}
