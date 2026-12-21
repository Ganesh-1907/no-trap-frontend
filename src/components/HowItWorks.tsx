import * as React from "react";
import { Link } from "@tanstack/react-router";
import { startProjectClick } from "@/lib/api";
import {
  FileText,
  FileCheck,
  CheckCircle2,
  Check,
  Plus,
  ArrowRight,
  ShieldCheck,
  Users,
  AlertCircle,
  IndianRupee,
  Calendar,
  Layers,
  Lock,
  Sparkles,
  MessageSquare,
  type LucideIcon,
} from "lucide-react";

type Tone = "provider" | "client";

type Step = {
  eyebrow: string;
  title: string;
  summary: string;
  points: { icon: LucideIcon; text: string }[];
  image: string;
  alt: string;
  tone: Tone;
  who: { text: string; dot: string };
  status: { text: string; icon?: LucideIcon; tone: "green" | "orange" };
};

const STEPS: Step[] = [
  {
    eyebrow: "Step 01 — Create an agreement",
    title: "Every great project starts with clarity.",
    summary:
      "Whether you're a service provider or a client, start by defining the requirements, deliverables, timeline, revision limits, and payment terms.",
    points: [
      { icon: FileText, text: "Clear deliverables defined" },
      { icon: Calendar, text: "4-week agreed timeline" },
      { icon: Layers, text: "Explicit revision limits" },
      { icon: IndianRupee, text: "Fair payment structure" },
    ],
    image: "/story-real/scene-1.jpg",
    alt: "Service provider creating a website project agreement at a sunlit minimalist desk",
    tone: "provider",
    who: { text: "Alex Rivera · Freelancer", dot: "#34D399" },
    status: { text: "Agreement created", tone: "green" },
  },
  {
    eyebrow: "Step 02 — Review & approve",
    title: "Same terms. Same understanding.",
    summary:
      "Both sides review the proposed agreement, request corrections if needed, and approve the final terms, including payment milestones.",
    points: [
      { icon: Users, text: "Both sides review together" },
      { icon: MessageSquare, text: "Instant corrections if needed" },
      { icon: CheckCircle2, text: "Mutual written approval" },
      { icon: ShieldCheck, text: "Milestone payment locked" },
    ],
    image: "/story-real/scene-3.jpg",
    alt: "Provider and client reviewing the same agreement document and payment milestones",
    tone: "provider",
    who: { text: "Alex & Sarah · Alignment", dot: "#34D399" },
    status: { text: "Approved by both", icon: Check, tone: "green" },
  },
  {
    eyebrow: "Step 03 — Changes without confusion",
    title: "New requirements? No surprises.",
    summary:
      "Either party can propose a change. The receiving party reviews the updated scope, cost, and timeline before approving it. Approved changes become part of the shared project record.",
    points: [
      { icon: AlertCircle, text: "Zero verbal misunderstandings" },
      { icon: Plus, text: "Transparent +3 pages added" },
      { icon: IndianRupee, text: "+₹15,000 cost upfront" },
      { icon: Check, text: "Scope updates after approval" },
    ],
    image: "/story-real/scene-2.jpg",
    alt: "Client requesting additional website pages and provider reviewing",
    tone: "client",
    who: { text: "Sarah Vance · Client", dot: "#FB923C" },
    status: { text: "Change requested", tone: "orange" },
  },
  {
    eyebrow: "Step 04 — Complete with confidence",
    title: "Finish the project. Keep the clarity.",
    summary:
      "Deliver the agreed work, settle payments, confirm completion, and retain the full history of agreements and approved changes.",
    points: [
      { icon: CheckCircle2, text: "100% deliverables verified" },
      { icon: Lock, text: "Final payment settled cleanly" },
      { icon: FileCheck, text: "Full change history preserved" },
      { icon: Users, text: "Repeat client relationships" },
    ],
    image: "/story-real/scene-4.jpg",
    alt: "Provider and client celebrating successful project completion with full clarity",
    tone: "provider",
    who: { text: "Alex & Sarah · Handshake", dot: "#34D399" },
    status: { text: "Project completed", icon: Sparkles, tone: "green" },
  },
];

const TONE = {
  provider: { text: "text-provider", soft: "bg-provider-soft text-provider", node: "bg-provider" },
  client: { text: "text-client", soft: "bg-client-soft text-client", node: "bg-client" },
} as const;

function Callout({
  children,
  className = "",
  align = "left",
  tone = "neutral",
  dot,
}: {
  children: React.ReactNode;
  className?: string;
  align?: "left" | "right";
  tone?: "neutral" | "green" | "orange";
  dot?: string;
}) {
  const toneClass =
    tone === "green" ? "text-success" : tone === "orange" ? "text-primary" : "text-foreground";
  return (
    <div
      className={`absolute z-10 inline-flex items-center gap-2 rounded-2xl bg-white px-3 py-1.5 text-xs font-semibold leading-none shadow-[0_8px_24px_-8px_rgba(13,21,39,0.28)] ${toneClass} ${className}`}
    >
      {dot ? <span className="h-2 w-2 rounded-full" style={{ backgroundColor: dot }} /> : null}
      {children}
      <span
        aria-hidden="true"
        className={`absolute -bottom-1 h-2.5 w-2.5 rotate-45 bg-white ${align === "right" ? "right-5" : "left-5"}`}
      />
    </div>
  );
}

export function HowItWorks() {
  // The spine fills up to whichever step is currently in view.
  const [activeStep, setActiveStep] = React.useState(1);
  const rows = React.useRef<(HTMLLIElement | null)[]>([]);

  React.useEffect(() => {
    if (typeof window === "undefined" || !("IntersectionObserver" in window)) return;
    const observers = rows.current.map((el, index) => {
      if (!el) return null;
      const observer = new IntersectionObserver(
        (entries) => entries.forEach((e) => e.isIntersecting && setActiveStep(index + 1)),
        { rootMargin: "-20% 0px -20% 0px", threshold: 0.25 },
      );
      observer.observe(el);
      return observer;
    });
    return () => observers.forEach((o) => o?.disconnect());
  }, []);

  return (
    <section
      id="how-it-works"
      aria-label="How NoTrap Works — From First Agreement to Final Delivery"
      className="relative w-full overflow-hidden border-t border-border bg-background py-16 sm:py-20 lg:py-24"
    >
      <div className="pointer-events-none absolute -left-40 top-1/4 h-96 w-96 rounded-full bg-success/10/60 blur-3xl" />
      <div className="pointer-events-none absolute -right-40 top-2/3 h-96 w-96 rounded-full bg-primary/10 blur-3xl" />

      <div className="relative mx-auto w-full max-w-[1560px] px-6 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-3xl pb-12 text-center lg:pb-16">
          <div className="inline-flex items-center gap-2 rounded-full border border-provider-soft bg-provider-soft px-4 py-1.5 shadow-2xs">
            <ShieldCheck className="h-4 w-4 shrink-0 text-provider" aria-hidden />
            <span className="text-xs font-black uppercase tracking-wider text-provider sm:text-[13px]">
              How NoTrap works
            </span>
          </div>
          <h2 className="mt-4 font-display text-3xl font-black tracking-tight text-foreground sm:text-4xl lg:text-5xl">
            One shared journey. Zero confusion.
          </h2>
          <p className="mx-auto mt-4 max-w-2xl text-base font-medium leading-relaxed text-muted-foreground sm:text-lg">
            From the first requirement to final project completion, both sides stay aligned through
            a clear agreement and approval process.
          </p>
        </div>

        <ol className="relative">
          {/* Desktop spine, filled up to the active step */}
          <div
            aria-hidden="true"
            className="absolute bottom-32 left-1/2 top-32 hidden w-0.5 -translate-x-1/2 bg-provider-soft lg:block"
          >
            <div
              className="w-full rounded-full bg-provider transition-all duration-500 ease-out motion-reduce:transition-none"
              style={{ height: `${((activeStep - 1) / (STEPS.length - 1)) * 100}%` }}
            />
          </div>

          {STEPS.map((step, i) => {
            const tone = TONE[step.tone];
            const imageLeft = i % 2 === 0;
            const reached = activeStep >= i + 1;
            const StatusIcon = step.status.icon;
            const num = String(i + 1).padStart(2, "0");
            return (
              <li
                key={step.title}
                ref={(el) => {
                  rows.current[i] = el;
                }}
                className="relative pb-16 last:pb-0 sm:pb-20 lg:pb-28"
              >
                {/* Phone spine */}
                <div
                  aria-hidden="true"
                  className="absolute bottom-0 left-4 top-2 w-0.5 bg-provider-soft lg:hidden"
                />
                <div
                  aria-hidden="true"
                  className={`absolute left-1.5 top-0 z-10 flex h-7 w-7 items-center justify-center rounded-full text-xs font-black text-white shadow-xs ring-4 ring-background lg:hidden ${tone.node}`}
                >
                  {num}
                </div>

                <div className="relative grid grid-cols-1 items-center gap-8 pl-12 lg:grid-cols-2 lg:gap-20 lg:pl-0 xl:gap-32">
                  {/* Desktop node */}
                  <div
                    aria-hidden="true"
                    className={`absolute left-1/2 top-1/2 z-10 hidden h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-display text-sm font-black transition-all duration-300 lg:flex ${
                      reached
                        ? `${tone.node} scale-105 text-white shadow-md ring-4 ring-provider-soft`
                        : "border-2 border-border bg-white text-muted-foreground shadow-sm"
                    }`}
                  >
                    {num}
                  </div>

                  {/* Photo: small leaf shape, tucked toward the spine */}
                  <div
                    className={`relative order-2 w-full max-w-[600px] ${
                      imageLeft
                        ? "lg:order-1 lg:justify-self-end"
                        : "lg:order-2 lg:justify-self-start"
                    }`}
                  >
                    <div className="aspect-[16/9] w-full overflow-hidden rounded-bl-[24px] rounded-br-[120px] rounded-tl-[120px] rounded-tr-[24px] bg-primary/5 shadow-[0_28px_48px_-28px_rgba(13,21,39,0.45)]">
                      <img
                        src={step.image}
                        alt={step.alt}
                        width={600}
                        height={338}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full select-none object-cover"
                      />
                    </div>
                    <Callout className="-left-2 top-6 sm:-left-6" dot={step.who.dot}>
                      {step.who.text}
                    </Callout>
                    <Callout
                      className="-right-2 bottom-8 sm:-right-6"
                      align="right"
                      tone={step.status.tone}
                    >
                      {StatusIcon ? (
                        <StatusIcon className="h-3.5 w-3.5" aria-hidden />
                      ) : (
                        <span
                          className={`h-2 w-2 rounded-full ${step.status.tone === "orange" ? "bg-primary" : "bg-success"}`}
                        />
                      )}
                      {step.status.text}
                    </Callout>
                  </div>

                  {/* Copy: plain text, no cards */}
                  <div
                    className={`order-1 max-w-[640px] ${
                      imageLeft
                        ? "lg:order-2 lg:justify-self-start"
                        : "lg:order-1 lg:justify-self-end"
                    }`}
                  >
                    <span className={`block text-sm font-bold ${tone.text}`}>{step.eyebrow}</span>
                    <h3 className="mt-3 font-display text-2xl font-black leading-[1.15] tracking-tight text-foreground sm:text-3xl lg:text-4xl">
                      {step.title}
                    </h3>
                    <p className="mt-5 text-base font-medium leading-relaxed text-muted-foreground sm:text-[17px]">
                      {step.summary}
                    </p>
                    <ul className="mt-7 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                      {step.points.map(({ icon: Icon, text }) => (
                        <li
                          key={text}
                          className="flex items-center gap-2.5 text-sm font-bold text-foreground"
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${tone.soft}`}
                          >
                            <Icon className="h-4 w-4" aria-hidden />
                          </span>
                          {text}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="relative mt-14 overflow-hidden rounded-3xl border border-success/25 bg-gradient-to-b from-success/5 to-success/10 p-8 text-center shadow-xs sm:p-12 lg:mt-20 lg:p-14">
          <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full bg-white/60 blur-2xl" />
          <div className="relative mx-auto max-w-2xl space-y-4 sm:space-y-5">
            <h3 className="font-display text-3xl font-black tracking-tight text-foreground sm:text-4xl lg:text-5xl">
              Ready to make your next project clearer?
            </h3>
            <p className="text-base font-medium leading-relaxed text-muted-foreground sm:text-lg">
              Create a shared project agreement in minutes. Record change requests with zero
              friction and protect both sides from scope creep.
            </p>
            <div className="flex justify-center pt-2">
              <Link
                to="/projects/new"
                onClick={startProjectClick}
                className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2.5 rounded-full bg-primary px-8 py-4 text-base font-bold text-white shadow-md transition hover:scale-[1.02] hover:bg-primary/90 active:scale-[0.98] sm:text-lg"
              >
                <span>Create your first agreement</span>
                <ArrowRight className="h-5 w-5 stroke-[2.5]" aria-hidden />
              </Link>
            </div>
            <p className="text-xs font-medium text-muted-foreground">
              No credit card required · Free for your first 3 agreements
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
