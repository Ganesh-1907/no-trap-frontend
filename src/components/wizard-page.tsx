import type { ReactNode } from "react";
import { Check, type LucideIcon } from "lucide-react";
import { SiteShell } from "@/components/site";
import { BreadcrumbBar, type Crumb } from "@/components/page-breadcrumbs";

export type WizardStep = {
  label: string;
  icon: LucideIcon;
};

/**
 * Step-by-step page: a lavender step list on the left, the current step's form on the right.
 * Steps before `current` show a tick, the current one is highlighted, later ones are dimmed.
 */
export function WizardPage({
  title,
  crumbs,
  steps,
  current,
  onStepClick,
  children,
}: {
  title: string;
  crumbs: Crumb[];
  steps: WizardStep[];
  current: number;
  /** Lets people jump back to a step they've already completed. */
  onStepClick?: ((index: number) => void) | undefined;
  children: ReactNode;
}) {
  return (
    <SiteShell workspace>
      <BreadcrumbBar items={crumbs} />
      <section className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 lg:px-10">
        <h1 className="font-display text-3xl font-bold tracking-tight text-foreground">{title}</h1>

        <div className="mt-5 overflow-hidden rounded-2xl border border-border bg-card shadow-lg shadow-slate-900/10 md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
          <nav
            aria-label={`${title} steps`}
            className="flex gap-1 overflow-x-auto bg-primary/10 p-2 md:flex-col md:gap-0 md:p-0 md:py-4"
          >
            {steps.map((s, i) => {
              const Icon = s.icon;
              const active = i === current;
              const done = i < current;
              const clickable = done && !!onStepClick;
              const cls = `flex w-full shrink-0 items-center gap-3 whitespace-nowrap rounded-lg px-4 py-3 text-left text-sm md:rounded-none md:border-l-4 md:px-6 md:py-4 md:text-base ${
                active
                  ? "border-primary bg-primary/15 font-semibold text-primary"
                  : done
                    ? "border-transparent text-foreground"
                    : "border-transparent text-muted-foreground/70"
              } ${clickable ? "cursor-pointer hover:bg-primary/10" : ""}`;
              const inner = (
                <>
                  {done ? (
                    <Check className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                  ) : (
                    <Icon className="h-5 w-5 shrink-0" aria-hidden />
                  )}
                  <span>{s.label}</span>
                </>
              );
              return clickable ? (
                <button key={s.label} type="button" onClick={() => onStepClick(i)} className={cls}>
                  {inner}
                </button>
              ) : (
                <div key={s.label} aria-current={active ? "step" : undefined} className={cls}>
                  {inner}
                </div>
              );
            })}
          </nav>

          <div className="flex min-h-[26rem] min-w-0 flex-col p-5 sm:p-8">{children}</div>
        </div>
      </section>
    </SiteShell>
  );
}

/** Label + control used by the wizard forms. */
export function WizardField({
  label,
  required,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block min-w-0">
      <span className="text-xs font-medium text-muted-foreground">
        {label}
        {required && <span className="ml-0.5 text-primary">*</span>}
      </span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}

export const wizardInputCls =
  "h-11 w-full rounded-lg border border-border bg-background px-3.5 text-sm text-foreground outline-none transition placeholder:text-muted-foreground/60 focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60";
