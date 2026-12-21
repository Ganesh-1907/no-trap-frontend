import { AlertTriangle, Check } from "lucide-react";

interface StoryPoint {
  lead: string;
  rest?: string;
}

interface StorySlide {
  id: number;
  accent: string;
  scene: string;
  title: string;
  subtitle: string;
  /** "tick" for agreed facts, "alert" for the trap in chapter 2 */
  marker: "tick" | "alert";
  points: StoryPoint[];
  speaker: string;
  speakerRole: string;
  speakerAvatar: string;
  quote: string;
}

const SLIDES: StorySlide[] = [
  {
    id: 1,
    accent: "#15af53",
    scene: "Scene 01 · Initial kickoff",
    title: "The original plan",
    subtitle:
      "The project starts with total clarity. Both sides align on a fixed set of deliverables, a 4-week timeline, and transparent milestones.",
    marker: "tick",
    points: [
      { lead: "5 core pages", rest: "Home, About, Services, Portfolio, Contact" },
      { lead: "4 weeks total", rest: "2 review milestones agreed" },
      { lead: "50% upfront, 50% on final sign-off" },
      { lead: "On track for week 4", rest: "zero disputes" },
    ],
    speaker: "Alex Rivera",
    speakerRole: "Freelance web developer",
    speakerAvatar: "AR",
    quote: "“Let's lock down a clean 5-page website with a 4-week delivery timeline.”",
  },
  {
    id: 2,
    accent: "#7677f4",
    scene: "Scene 02 · Mid-project creep",
    title: "One more request...",
    subtitle:
      "Midway through the project, exciting new ideas emerge. A simple casual ask in Slack or WhatsApp can silently snowball into unpaid weeks.",
    marker: "alert",
    points: [
      { lead: "Agreed baseline", rest: "5 pages (Home, About, Services...)" },
      {
        lead: "Requested: +3 new pages",
        rest: "blog, filterable case studies, custom pricing calculator",
      },
      { lead: "Not agreed yet", rest: "nothing is recorded, nothing is priced" },
      {
        lead: "The trap",
        rest: "unrecorded verbal asks lead to an average 40% timeline delay and unpaid revisions",
      },
    ],
    speaker: "Sarah Vance",
    speakerRole: "Client & founder",
    speakerAvatar: "SV",
    quote: "“Hey! Could we quickly add a blog, case studies, and pricing calculator?”",
  },
  {
    id: 3,
    accent: "#2c2c7d",
    scene: "Scene 03 · Mutual alignment",
    title: "Make the change clear",
    subtitle:
      "No awkward confrontations. NoTrap instantly generates an explicit change order showing the scope, extra time, and cost upfront for client sign-off.",
    marker: "tick",
    points: [
      { lead: "+3 pages", rest: "blog, case studies, pricing" },
      { lead: "+$600 USD", rest: "priced upfront, no surprises" },
      { lead: "+1 week", rest: "new total: 5 weeks" },
    ],
    speaker: "Both parties",
    speakerRole: "Mutual agreement",
    speakerAvatar: "NT",
    quote: "“Let's agree on +1 week and +$600 upfront so everyone stays happy.”",
  },
  {
    id: 4,
    accent: "#15af53",
    scene: "Scene 04 · Happy delivery",
    title: "No surprises, ever",
    subtitle:
      "The final project is delivered right on the updated 5-week date. The client gets their extra features, the developer gets paid fairly, and the relationship thrives.",
    marker: "tick",
    points: [
      { lead: "8 pages delivered", rest: "5 original + 3 approved" },
      { lead: "5 weeks", rest: "delivered on schedule" },
      { lead: "100% paid in full", rest: "+$600 included" },
      { lead: "Zero disputes", rest: "5-star client relationship, repeat business secured" },
    ],
    speaker: "Both parties",
    speakerRole: "Successful delivery",
    speakerAvatar: "★",
    quote: "“Delivered on schedule, paid in full, and zero scope misunderstandings!”",
  },
];

export function StoryCarousel() {
  return (
    <section
      id="story-carousel"
      aria-labelledby="story-title"
      className="relative w-full overflow-hidden border-t border-border bg-background py-16 sm:py-20 lg:py-24"
    >
      <div className="mx-auto w-full max-w-[1560px] px-6 sm:px-8 lg:px-10">
        <header className="text-center">
          <h2
            id="story-title"
            className="font-display text-[1.65rem] font-medium leading-tight tracking-[-0.02em] text-foreground min-[420px]:text-3xl sm:whitespace-nowrap sm:text-4xl lg:text-5xl"
          >
            5 pages became 8, and nobody argued.
          </h2>
          <p className="mt-3 text-base leading-7 text-muted-foreground sm:text-lg">
            Follow one project from handshake to sign-off.
          </p>
        </header>

        <ol className="mt-12 grid gap-x-8 gap-y-14 sm:grid-cols-2 lg:mt-16 xl:grid-cols-4">
          {SLIDES.map((slide, index) => {
            const Marker = slide.marker === "alert" ? AlertTriangle : Check;
            return (
              <li key={slide.id} className="flex flex-col">
                {/* Numbered node on a rule: the four chapters read as one timeline */}
                <div className="flex items-center gap-3" aria-hidden="true">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-base font-black text-white"
                    style={{ backgroundColor: slide.accent }}
                  >
                    {index + 1}
                  </span>
                  <span className="h-px flex-1 bg-border" />
                </div>

                <p className="mt-6 text-sm font-semibold" style={{ color: slide.accent }}>
                  {slide.scene}
                </p>
                <h3 className="mt-1.5 font-display text-2xl font-medium leading-[1.15] tracking-[-0.015em] text-foreground sm:text-[1.7rem]">
                  {slide.title}
                </h3>
                <p className="mt-3 text-[15px] leading-relaxed text-muted-foreground">{slide.subtitle}</p>

                <ul className="mt-5 space-y-3 border-t border-border pt-5">
                  {slide.points.map((p) => (
                    <li key={p.lead} className="flex items-start gap-2.5 text-sm leading-snug">
                      <span
                        aria-hidden="true"
                        className="mt-px flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                        style={{ backgroundColor: `${slide.accent}1f`, color: slide.accent }}
                      >
                        <Marker className="h-3 w-3 stroke-[3]" />
                      </span>
                      <span className="text-muted-foreground">
                        <strong className="font-bold text-foreground">{p.lead}</strong>
                        {p.rest ? <> · {p.rest}</> : null}
                      </span>
                    </li>
                  ))}
                </ul>

                <figure className="m-0 mt-auto pt-7">
                  <blockquote
                    className="border-l-2 pl-3.5 font-display text-base font-medium italic leading-snug text-foreground"
                    style={{ borderColor: slide.accent }}
                  >
                    {slide.quote}
                  </blockquote>
                  <figcaption className="mt-3 flex items-center gap-2.5 pl-3.5 text-sm">
                    <span
                      aria-hidden="true"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: slide.accent }}
                    >
                      {slide.speakerAvatar}
                    </span>
                    <span className="leading-tight">
                      <span className="block font-semibold text-foreground">{slide.speaker}</span>
                      <span className="block text-muted-foreground">{slide.speakerRole}</span>
                    </span>
                  </figcaption>
                </figure>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
