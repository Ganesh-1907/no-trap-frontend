import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { StoryCarousel } from "@/components/StoryCarousel";
import { HowItWorks } from "@/components/HowItWorks";
import { HeroDiagram } from "@/components/HeroDiagram";
import { BrandQuoteBanner } from "@/components/BrandQuoteBanner";
import { FinalCtaBanner } from "@/components/FinalCtaBanner";
import { FooterNav, HeaderBar, MobileNav } from "@/components/site";
import {
  FileText,
  Mic,
  Lock,
  User,
  Check,
  MessageSquareWarning,
  Send,
  ArrowLeftRight,
  ShieldCheck,
  ArrowRight,
  Play,
  Users,
  Zap,
  EyeOff,
} from "lucide-react";
import { pageHead, siteJsonLd } from "@/lib/seo";
import { NEW_PROJECT_PATH, SIGN_IN_THEN_NEW_PROJECT, isSignedIn } from "@/lib/api";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead({
      title: "NoTrap — Shared agreements for providers and clients",
      description:
        "NoTrap gives freelancers, agencies and their clients one shared record of scope, files and voice notes, with every change approved before work continues.",
      path: "/",
      jsonLd: siteJsonLd(),
    }),
  component: Index,
});

function Index() {
  const [note, setNote] = useState<string | null>(null);
  const start = () => document.getElementById("preview")?.scrollIntoView({ behavior: "smooth" });

  return (
    <div className="min-h-dvh font-sans bg-background">
      <header className="sticky top-0 z-20 border-b border-border/40 bg-background/95 backdrop-blur-sm">
        <HeaderBar fullWidth={false} />
        {note && (
          <div role="status" className="bg-warning/25 px-4 py-2 text-center text-sm">
            {note}{" "}
            <button className="ml-2 underline" onClick={() => setNote(null)}>
              Dismiss
            </button>
          </div>
        )}
      </header>

      <main id="main" tabIndex={-1} className="overflow-x-clip pb-20 outline-none sm:pb-0">
        {/* Hero Section: occupies the full viewport height down to the bottom wave */}
        <section className="legacy-hero relative min-h-[calc(100vh-62px)] lg:h-[calc(100vh-62px)] flex flex-col justify-between overflow-hidden bg-background">
          <div className="mx-auto w-full max-w-[1580px] 2xl:max-w-[1660px] px-6 sm:px-8 lg:px-10 pt-2 sm:pt-3 lg:pt-4 pb-2 flex-1 flex flex-col justify-center">
            <div className="flex flex-col lg:flex-row items-center justify-center lg:justify-start gap-3 lg:gap-4 xl:gap-6 w-full">
              {/* Left Column: Copy & Actions */}
              <div className="w-full lg:w-[46%] xl:w-[46%] shrink-0 flex flex-col items-start z-10">
                {/* Mint Pill Badge */}
                <div className="inline-flex items-center gap-2.5 rounded-full border border-success/25 bg-success/10 px-4 py-2 shadow-2xs">
                  <ShieldCheck className="h-4.5 w-4.5 text-success shrink-0" />
                  <span className="text-xs sm:text-[13px] font-black tracking-wider text-success uppercase">
                    CLEAR AGREEMENTS. NO SCOPE CREEP.
                  </span>
                </div>

                {/* Main Headline */}
                <h1 className="mt-4 sm:mt-5 lg:mt-6 font-display font-black text-5xl sm:text-6xl lg:text-[60px] xl:text-[72px] 2xl:text-[80px] leading-[1.05] tracking-tight text-foreground">
                  <span className="mb-2 block text-lg sm:text-xl lg:text-2xl font-bold tracking-tight text-muted-foreground">
                    NoTrap
                  </span>
                  Turn Ideas into
                  <br />
                  Agreements.
                  <br />
                  <span className="text-primary">Not Disputes.</span>
                </h1>

                {/* Subtitle */}
                <p className="mt-4 sm:mt-5 text-muted-foreground text-base sm:text-lg lg:text-[20px] xl:text-[22px] leading-relaxed max-w-xl font-medium">
                  NoTrap helps freelancers, agencies, and clients agree on the work upfront, track
                  every change, and keep projects on time and on budget.
                </p>

                {/* Call to Actions */}
                <div className="mt-6 sm:mt-7 lg:mt-8 flex flex-wrap sm:flex-nowrap items-center gap-3.5 sm:gap-4">
                  <button
                    type="button"
                    onClick={() =>
                      window.location.assign(
                        isSignedIn() ? NEW_PROJECT_PATH : SIGN_IN_THEN_NEW_PROJECT,
                      )
                    }
                    className="inline-flex items-center justify-center gap-2.5 sm:gap-3 rounded-full bg-primary px-7 sm:px-8 py-3.5 sm:py-4 text-base sm:text-lg font-bold text-white shadow-md hover:bg-primary/90 hover:scale-[1.02] active:scale-[0.98] transition cursor-pointer shrink-0"
                  >
                    <span>Start an agreement</span>
                    <ArrowRight className="h-5 w-5 stroke-[2.5]" />
                  </button>
                  <button
                    onClick={start}
                    className="inline-flex items-center justify-center gap-2.5 sm:gap-3 rounded-full border border-border bg-white/80 hover:bg-white px-6 sm:px-7 py-3.5 sm:py-4 text-base sm:text-lg font-bold text-foreground transition cursor-pointer shadow-2xs shrink-0"
                  >
                    <span className="flex h-5.5 w-5.5 items-center justify-center rounded-full bg-primary text-white shrink-0">
                      <Play className="h-2.5 w-2.5 sm:h-3 sm:w-3 fill-current ml-0.5" />
                    </span>
                    <span>Watch how it works</span>
                  </button>
                </div>

                {/* 3 Value Propositions with Dividers */}
                <div className="mt-8 sm:mt-9 lg:mt-10 flex flex-wrap sm:flex-nowrap items-center gap-4 sm:gap-5 xl:gap-6 w-full">
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
                      <Zap className="h-5.5 w-5.5 stroke-[2.2] fill-success" />
                    </div>
                    <span className="text-xs sm:text-[14px] xl:text-[15px] font-bold text-foreground leading-snug">
                      Clear scope
                      <br />
                      from day one
                    </span>
                  </div>

                  <div className="hidden sm:block h-7 w-px bg-border shrink-0" />

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
                      <ArrowLeftRight className="h-5.5 w-5.5 stroke-[2]" />
                    </div>
                    <span className="text-xs sm:text-[14px] xl:text-[15px] font-bold text-foreground leading-snug">
                      Track &amp; approve
                      <br />
                      all changes
                    </span>
                  </div>

                  <div className="hidden sm:block h-7 w-px bg-border shrink-0" />

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="flex h-11 w-11 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
                      <Users className="h-5.5 w-5.5 stroke-[2]" />
                    </div>
                    <span className="text-xs sm:text-[14px] xl:text-[15px] font-bold text-foreground leading-snug">
                      Better client
                      <br />
                      relationships
                    </span>
                  </div>
                </div>
              </div>

              {/* Right Column: Workflow Diagram with Real Persons */}
              <div className="w-full lg:w-[52%] lg:max-w-none lg:shrink-0 lg:ml-auto flex items-center justify-center lg:justify-start z-10 mt-6 lg:mt-0">
                <HeroDiagram />
              </div>
            </div>
          </div>

          {/* Organic Bottom Wave - naturally framing the hero */}
          <div className="w-full shrink-0 overflow-hidden leading-none pointer-events-none -mb-1 -mt-8 sm:-mt-12 lg:-mt-16 xl:-mt-20 z-0">
            <svg
              className="w-full h-24 sm:h-28 lg:h-36 xl:h-44 text-primary/10"
              viewBox="0 0 1440 140"
              preserveAspectRatio="none"
            >
              {/* Layer 1: Pale lavender wave */}
              <path
                d="M 0 40 C 240 75, 420 95, 640 80 C 880 65, 1120 25, 1440 45 L 1440 140 L 0 140 Z"
                fill="#f7f7fe"
              />
              {/* Layer 2: Lavender wave */}
              <path
                d="M 520 140 C 660 85, 780 48, 920 48 C 1080 48, 1200 110, 1330 106 C 1370 104, 1410 88, 1440 70 L 1440 140 L 520 140 Z"
                fill="currentColor"
              />
              <path
                d="M 520 140 C 660 85, 780 48, 920 48 C 1080 48, 1200 110, 1330 106 C 1370 104, 1410 88, 1440 70"
                fill="none"
                stroke="#d9d9fb"
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
        </section>

        {/* Section 2: Scope-Creep Story Carousel */}
        <StoryCarousel />

        {/* Section 3: How NoTrap Works — From First Agreement to Final Delivery */}
        <HowItWorks />

        {/* Section 4: Brand Quote Banner */}
        <BrandQuoteBanner />

        {/* Section 5: Final Call-to-Action Banner */}
        <FinalCtaBanner />

        {/* Privacy */}
        <section
          aria-labelledby="privacy-title"
          className="relative overflow-hidden border-t border-border px-6 py-20 sm:px-8 sm:py-24 lg:px-10 lg:py-28"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -left-40 top-0 h-96 w-96 rounded-full bg-provider-soft blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-40 bottom-0 h-96 w-96 rounded-full bg-client-soft blur-3xl"
          />

          <div className="relative mx-auto w-full max-w-[1280px]">
            <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_1.2fr] lg:gap-20">
              {/* Message */}
              <div>
                <h2
                  id="privacy-title"
                  className="font-display text-4xl font-black leading-[1.08] tracking-tight text-foreground sm:text-5xl lg:text-6xl"
                >
                  Privacy is the point
                </h2>
                <p className="mt-5 max-w-md text-lg leading-relaxed text-muted-foreground sm:text-xl">
                  Your agreement is visible only to the client and the service provider, plus any
                  team members added to the project. NoTrap staff do not browse it; a small support
                  team can access stored content only when strictly necessary to help you, keep the
                  service secure, or investigate abuse.
                </p>

                {/* Honest status */}
                <div className="mt-9 max-w-md">
                  <h3 className="font-display text-xl font-black text-foreground sm:text-2xl">
                    Honest status
                  </h3>
                  <ul className="mt-5 space-y-4">
                    {[
                      "Accounts, agreements and files are stored on our servers.",
                      "End-to-end encryption is not built yet.",
                      "A small number of authorized NoTrap staff can access stored content only to help you, keep the service secure, or investigate abuse.",
                    ].map((point) => (
                      <li key={point} className="flex items-start gap-3.5">
                        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-warning text-foreground shadow-sm">
                          <Check className="h-3.5 w-3.5 stroke-[3]" aria-hidden />
                        </span>
                        <span className="text-base leading-relaxed text-foreground sm:text-lg">
                          {point}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Access drawn: two parties, one private record, no routine NoTrap access */}
              <figure
                className="p-2 sm:p-4"
                aria-label="Diagram: the provider and the client share one private record. NoTrap staff have no routine access to it."
              >
                <div className="flex items-center">
                  <div className="flex shrink-0 flex-col items-center gap-2">
                    <img
                      src="/hero/man-v3.webp"
                      alt="The service provider"
                      width={487}
                      height={298}
                      loading="lazy"
                      decoding="async"
                      className="h-[72px] w-auto sm:h-[120px] lg:h-[96px] xl:h-[140px]"
                    />
                    <span className="text-sm font-bold text-provider">Provider</span>
                  </div>

                  <span aria-hidden className="h-0.5 min-w-0 flex-1 rounded-full bg-provider/60" />

                  <div className="relative flex h-[72px] w-[72px] shrink-0 flex-col items-center justify-center gap-1 rounded-2xl bg-primary text-white shadow-lg sm:h-28 sm:w-28 sm:gap-1.5">
                    <FileText className="h-5 w-5 text-white/70 sm:h-7 sm:w-7" aria-hidden />
                    <span className="text-[11px] font-bold sm:text-[13px]">Agreement</span>
                    <span className="absolute -right-3 -top-3 flex h-8 w-8 items-center justify-center rounded-full bg-warning text-foreground shadow-md">
                      <Lock className="h-4 w-4" aria-hidden />
                    </span>
                  </div>

                  <span aria-hidden className="h-0.5 min-w-0 flex-1 rounded-full bg-client/60" />

                  <div className="flex shrink-0 flex-col items-center gap-2">
                    <img
                      src="/hero/woman-v3.webp"
                      alt="The client"
                      width={476}
                      height={374}
                      loading="lazy"
                      decoding="async"
                      className="h-[72px] w-auto sm:h-[120px] lg:h-[96px] xl:h-[140px]"
                    />
                    <span className="text-sm font-bold text-client">Client</span>
                  </div>
                </div>

                {/* Broken connector: NoTrap is kept outside */}
                <div className="mt-3 flex flex-col items-center" aria-hidden>
                  <span className="h-8 border-l-2 border-dashed border-primary/30" />
                </div>
                <div className="mx-auto flex w-fit items-center gap-3 rounded-full bg-warning py-2 pl-2 pr-5 text-foreground shadow-[0_12px_28px_-12px_rgba(13,21,39,0.5)]">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-white">
                    <EyeOff className="h-4 w-4" aria-hidden />
                  </span>
                  <span className="text-sm font-medium sm:text-base">
                    <strong className="font-display text-lg font-black sm:text-xl">
                      NoTrap
                    </strong>{" "}
                    staff have no routine access
                  </span>
                </div>
                <figcaption className="mt-5 text-center text-sm text-muted-foreground">
                  How access works today. Limited support access is explained in our{" "}
                  <Link
                    to="/privacy"
                    className="font-semibold text-provider underline underline-offset-2"
                  >
                    privacy policy
                  </Link>
                  .
                </figcaption>
              </figure>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-sm">
          <span className="font-display">© 2026 NoTrap</span>
          <FooterNav />
        </div>
      </footer>
      <MobileNav />
    </div>
  );
}
