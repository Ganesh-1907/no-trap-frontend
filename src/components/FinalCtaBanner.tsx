import { Link } from "@tanstack/react-router";
import { startProjectClick } from "@/lib/api";
import { ArrowRight } from "lucide-react";

const STEPS = [
  {
    title: "Create the agreement",
    text: "Add the deliverables, timeline, revision limits and payment terms.",
  },
  {
    title: "Share the request ID",
    text: "Your client enters it to see exactly what you defined, including any voice memos.",
  },
  {
    title: "Sign off together",
    text: "Both sides approve. Anything new after that goes through a change request.",
  },
];

export function FinalCtaBanner() {
  const scrollToHowItWorks = () => {
    document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <section
      id="final-cta"
      aria-labelledby="final-cta-title"
      className="relative w-full overflow-hidden border-t border-primary bg-primary py-20 text-white sm:py-24 lg:py-28"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 -top-32 h-96 w-96 rounded-full bg-provider/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-32 -right-32 h-96 w-96 rounded-full bg-client/20 blur-3xl"
      />

      <div className="relative mx-auto grid w-full max-w-[1560px] items-center gap-12 px-6 sm:px-8 lg:grid-cols-2 lg:gap-24 lg:px-10">
        <div>
          <h2
            id="final-cta-title"
            className="font-display text-4xl font-black leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl"
          >
            Make clarity your first deliverable.
          </h2>
          <p className="mt-5 max-w-xl text-base font-medium leading-relaxed text-white/75 sm:text-lg">
            Set expectations early, handle changes transparently, and keep everyone on the same
            page, from the first conversation to the final delivery.
          </p>

          <div className="mt-8 flex flex-col items-stretch gap-3.5 sm:flex-row sm:items-center sm:gap-4">
            <Link
              to="/projects/new"
              onClick={startProjectClick}
              className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2.5 rounded-full bg-warning px-7 py-3.5 text-base font-extrabold text-foreground shadow-lg transition-all hover:scale-[1.02] hover:shadow-xl active:scale-[0.98] sm:px-8 sm:py-4 sm:text-lg"
            >
              <span>Create your first agreement</span>
              <ArrowRight className="h-5 w-5 stroke-[2.5]" aria-hidden />
            </Link>
            <button
              type="button"
              onClick={scrollToHowItWorks}
              className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/5 px-6 py-3.5 text-base font-bold text-white transition-all hover:border-white/60 hover:bg-white/10 sm:px-7 sm:py-4 sm:text-lg"
            >
              Explore how it works
            </button>
          </div>
        </div>

        {/* What happens next: plain numbered steps, no cards or photos */}
        <ol className="divide-y divide-white/10 border-y border-white/10">
          {STEPS.map((step, i) => (
            <li key={step.title} className="flex items-start gap-5 py-6 sm:gap-6 sm:py-7">
              <span
                aria-hidden="true"
                className="w-10 shrink-0 font-display text-4xl font-black leading-none text-warning sm:text-5xl"
              >
                {i + 1}
              </span>
              <div>
                <h3 className="font-display text-xl font-bold sm:text-2xl">{step.title}</h3>
                <p className="mt-1.5 text-[15px] leading-relaxed text-white/75 sm:text-base">
                  {step.text}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
