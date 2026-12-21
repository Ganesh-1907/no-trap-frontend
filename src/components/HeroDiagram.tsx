import * as React from "react";
import { Briefcase, Check, FileText, Handshake, UserRound } from "lucide-react";

/**
 * Hero illustration: only five things, each on its own colour.
 * Service Provider (mint) high-left, Project Agreement in the middle, Client (peach) low-right.
 * Below `lg` the same parts stack top to bottom so it works in the app.
 */

const SCRIPT: React.CSSProperties = {
  fontFamily: '"Newsreader", Georgia, "Times New Roman", serif',
  fontStyle: "italic",
  fontWeight: 500,
};

function RoleTag({
  icon,
  title,
  sub,
  bg,
  accent,
  className = "",
  compact = false,
}: {
  icon: React.ReactNode;
  title: string;
  sub?: string;
  bg: string;
  accent: string;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={`absolute z-30 flex items-center gap-3 rounded-2xl py-2 pl-2.5 pr-5 shadow-[0_10px_24px_-12px_rgba(13,21,39,0.35)] ${compact ? "lg:w-auto lg:items-start lg:gap-0 lg:whitespace-nowrap lg:rounded-2xl lg:border lg:border-[#15af53]/15 lg:px-3.5 lg:py-3" : ""} ${className}`}
      style={{ backgroundColor: bg }}
    >
      <span
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white ${compact ? "lg:hidden" : ""}`}
        style={{ backgroundColor: accent }}
      >
        {icon}
      </span>
      <span className="leading-tight text-foreground" style={SCRIPT}>
        <span
          className={`block text-[22px] sm:text-[24px] ${compact ? "lg:text-[20px] lg:leading-[1.1]" : "lg:text-[26px]"}`}
        >
          {title}
        </span>
        {sub && (
          <span
            className={`block text-[14px] opacity-80 sm:text-[15px] ${compact ? "lg:mt-1 lg:text-[13px] lg:leading-tight" : "lg:text-[16px]"}`}
          >
            {sub}
          </span>
        )}
      </span>
    </div>
  );
}

function Bubble({
  icon,
  children,
  className = "",
  tail,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  tail: string;
}) {
  return (
    <div
      className={`relative z-30 mt-4 flex items-center gap-2.5 rounded-2xl bg-white px-3.5 py-2.5 text-[14px] font-medium leading-snug text-foreground shadow-[0_12px_28px_-12px_rgba(13,21,39,0.32)] sm:text-[15px] lg:absolute lg:mt-0 lg:text-[16px] ${className}`}
    >
      {icon}
      <span>{children}</span>
      <span aria-hidden="true" className={`absolute hidden h-3.5 w-3.5 rotate-45 bg-white lg:block ${tail}`} />
    </div>
  );
}

const DESIGN_W = 880;

export function HeroDiagram() {
  const outer = React.useRef<HTMLDivElement>(null);

  // Desktop: design the picture at one fixed size and scale it as a unit,
  // so text and shapes keep their proportions on every screen width.
  React.useEffect(() => {
    const el = outer.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => el.style.setProperty("--s", String(el.clientWidth / DESIGN_W));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={outer} className="relative w-full lg:aspect-[880/780]" style={{ ["--s" as string]: 1 }}>
    <div className="flex w-full flex-col gap-6 sm:gap-8 lg:absolute lg:left-0 lg:top-0 lg:block lg:h-[780px] lg:w-[880px] lg:origin-top-left lg:gap-0 lg:[transform:scale(var(--s,1))]">
      {/* Service Provider: sits high-left, mint shapes behind the person only */}
      <div className="hero-float relative z-20 mb-2 mt-20 w-[80%] self-start sm:mt-24 sm:w-[56%] lg:absolute lg:left-[0.5%] lg:top-[5.5%] lg:mb-0 lg:mt-0 lg:w-[40%]">
        <div
          aria-hidden="true"
          className="absolute left-[46%] top-[-28%] aspect-[1.05/1] w-[100%] -translate-x-1/2 rounded-[52%_48%_56%_44%/46%_56%_44%_54%] bg-[#CDEFDF]"
        />
        <div
          aria-hidden="true"
          className="absolute left-1/2 top-[-12%] aspect-square w-[72%] -translate-x-1/2 rounded-[56%_44%_52%_48%/48%_54%_46%_52%] bg-[#9EE0C2]"
        />
        <img
          src="/hero/man-v3.webp"
          width={487}
          height={298}
          decoding="async"
          alt="Service provider working on a project agreement"
          className="relative z-10 block h-auto w-full select-none drop-shadow-[0_18px_18px_rgba(13,21,39,0.25)]"
          draggable={false}
          loading="eager"
        />
        <RoleTag
          icon={<Briefcase className="h-5 w-5" />}
          title="Service Provider"
          sub="(Freelancer / Agency)"
          bg="#BFE8D5"
          accent="#15af53"
          compact
          className="left-0 top-[-46%] lg:-left-[30%] lg:top-[16%]"
        />
        <Bubble
          icon={
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-success/10 text-success">
              <FileText className="h-4 w-4" />
            </span>
          }
          tail="-left-1.5 top-5"
          className="lg:left-[80%] lg:top-[4%] lg:w-[84%]"
        >
          Create agreement with all requirements.
        </Bubble>
      </div>

      {/* Agreement: the centre of the story */}
      <div className="relative z-10 w-[90%] self-center rounded-3xl border border-border bg-white p-4 shadow-[0_2px_8px_-4px_rgba(13,21,39,0.12)] sm:w-[64%] sm:p-5 lg:absolute lg:left-[31%] lg:top-[31.7%] lg:w-[31%] lg:self-auto lg:p-5">
        <div className="flex flex-col items-center text-center">
          <Handshake className="h-8 w-8 text-success lg:h-9 lg:w-9" strokeWidth={2.2} />
          <h3 className="mt-1.5 whitespace-nowrap font-display text-xl font-bold text-foreground sm:text-[22px] lg:text-[22px]">
            Project Agreement
          </h3>
        </div>
        <ul className="mt-3.5 space-y-2.5 text-[15px] font-medium text-foreground sm:text-base lg:space-y-2.5 lg:text-[17px]">
          {["Project Scope", "Deliverables", "Timeline", "Payment Terms", "Revision Rounds"].map((item) => (
            <li key={item} className="flex items-center gap-3 border-b border-border pb-2.5 last:border-b-0 last:pb-0">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-success text-white lg:h-[22px] lg:w-[22px]">
                <Check className="h-3 w-3 stroke-[3.5]" />
              </span>
              {item}
            </li>
          ))}
        </ul>
        <div className="mt-4 flex items-end justify-between gap-2 pt-1">
          <img
            src="/hero/signature.png"
            width={160}
            height={56}
            alt="Signature"
            className="h-9 w-auto mix-blend-multiply sm:h-10 lg:h-9"
            draggable={false}
          />
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E1F4EA] px-3.5 py-1.5 text-xs font-semibold text-success sm:text-sm">
            <Check className="h-3.5 w-3.5 stroke-[3]" /> Signed
          </span>
        </div>
      </div>

      {/* Client: sits low-right, peach shapes behind the person only */}
      <div className="hero-float hero-float-b relative z-20 mt-20 w-[74%] self-end sm:mt-24 sm:w-[50%] lg:absolute lg:bottom-[3.5%] lg:right-[2%] lg:mt-0 lg:w-[36%]">
        <div
          aria-hidden="true"
          className="absolute left-[56%] top-[-18%] aspect-[1.05/1] w-[100%] -translate-x-1/2 rounded-[46%_54%_50%_50%/54%_46%_54%_46%] bg-[#FFDDC6]"
        />
        <div
          aria-hidden="true"
          className="absolute left-[60%] top-[-6%] aspect-square w-[74%] -translate-x-1/2 rounded-[46%_54%_50%_50%/54%_46%_54%_46%] bg-[#FFBE96]"
        />
        <img
          src="/hero/woman-v3.webp"
          width={476}
          height={374}
          decoding="async"
          alt="Client approving the project agreement"
          className="relative z-10 block h-auto w-full select-none drop-shadow-[0_18px_18px_rgba(13,21,39,0.25)]"
          draggable={false}
          loading="eager"
        />
        <RoleTag
          icon={<UserRound className="h-5 w-5" />}
          title="Client"
          bg="#FFD3B8"
          accent="#7677f4"
          className="right-0 top-[-24%] lg:right-0 lg:top-[-28%]"
        />
        <Bubble
          icon={
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-success text-white">
              <Check className="h-[18px] w-[18px] stroke-[3]" />
            </span>
          }
          tail="-top-1.5 left-[62%]"
          className="lg:left-0 lg:top-[106%] lg:w-[100%]"
        >
          Review and approve the agreement.
        </Bubble>
      </div>
    </div>
    </div>
  );
}
