import { type ReactNode } from "react";
import { SiteShell } from "@/components/site";

/** Shared control styles for the signed-in workspace: 44px targets, the app accent, the scoped focus ring. */
export const appBtnPrimary =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md bg-app-accent px-5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-50";
export const appBtnGhost =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-app-line bg-app-surface px-5 text-sm font-semibold text-app-ink transition hover:border-app-accent hover:text-app-accent-ink disabled:opacity-50";
export const appInput =
  "min-h-11 w-full rounded-md border border-app-line bg-app-surface px-3 text-base text-app-ink placeholder:text-app-muted disabled:opacity-60";
/** Small secondary action (row buttons, inline "Add scope"): 36px tall, well above the 24px minimum. */
export const appBtnSmall =
  "inline-flex min-h-9 min-w-9 items-center justify-center gap-1.5 rounded-md border border-app-line bg-app-surface px-3 text-sm font-medium text-app-ink transition hover:border-app-accent hover:text-app-accent-ink disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:opacity-50";

const sk = "app-skeleton";

/**
 * Loading placeholder with the shape of the page that is coming, so the layout does not jump when data arrives.
 * `list` = a page heading and project cards (`cards` = just the cards); `project` = the project header, tab rail and a content card;
 * `form` = a narrow form card. It is one polite status for assistive technology; the shapes are decoration.
 */
export function AppSkeleton({
  kind,
  label = "Loading…",
}: {
  kind: "list" | "cards" | "project" | "form";
  label?: string;
}) {
  return (
    <div role="status" aria-busy="true" aria-label={label}>
      <div aria-hidden="true">
        {kind === "list" || kind === "cards" ? (
          <>
            {kind === "list" ? (
              <div className="mb-6 space-y-2">
                <div className={`${sk} h-8 w-40`} />
                <div className={`${sk} h-4 w-full max-w-md`} />
              </div>
            ) : null}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((i) => (
                <div key={i} className="app-card space-y-3">
                  <div className={`${sk} h-5 w-3/4`} />
                  <div className={`${sk} h-4 w-1/3`} />
                  <div className={`${sk} h-6 w-1/2`} />
                </div>
              ))}
            </div>
          </>
        ) : kind === "project" ? (
          <>
            <div className="mb-6 space-y-3">
              <div className={`${sk} h-8 w-2/3`} />
              <div className={`${sk} h-5 w-40`} />
            </div>
            <div className="md:grid md:grid-cols-[14rem_minmax(0,1fr)] md:gap-8">
              <div className={`${sk} mb-6 h-12 md:mb-0 md:h-64`} />
              <div className="app-card space-y-3">
                <div className={`${sk} h-6 w-1/4`} />
                <div className={`${sk} h-4 w-full`} />
                <div className={`${sk} h-4 w-5/6`} />
                <div className={`${sk} h-24 w-full`} />
              </div>
            </div>
          </>
        ) : (
          <div className="mx-auto max-w-2xl">
            <div className="mb-6 space-y-2">
              <div className={`${sk} h-8 w-48`} />
              <div className={`${sk} h-4 w-72 max-w-full`} />
            </div>
            <div className="app-card space-y-4">
              <div className={`${sk} h-11 w-full`} />
              <div className={`${sk} h-11 w-full`} />
              <div className={`${sk} h-11 w-1/3`} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Page container for every signed-in `/projects` screen. The top bar (logo, Projects link, profile menu) and footer
 * come from `SiteShell`, so there is one header for the whole product; this only sets width, spacing and the optional
 * page heading. Pages that render their own `<h1>` (the project shell does) simply omit `title`.
 */
export function AppShell({
  children,
  title,
  description,
  actions,
  width = "wide",
}: {
  children: ReactNode;
  /** The page's single `<h1>`. */
  title?: ReactNode;
  description?: ReactNode;
  /** Buttons shown on the right of the heading. */
  actions?: ReactNode;
  /** `narrow` suits forms; `wide` suits lists and the project workspace. */
  width?: "narrow" | "wide";
}) {
  return (
    <SiteShell workspace>
      <div
        className={`app-shell mx-auto w-full px-4 py-6 sm:px-8 sm:py-8 ${
          width === "narrow" ? "max-w-2xl" : "max-w-[1280px]"
        }`}
      >
        {title ? (
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="app-h1 font-display">{title}</h1>
              {description ? <p className="app-muted mt-1 max-w-2xl">{description}</p> : null}
            </div>
            {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
          </div>
        ) : null}
        {children}
      </div>
    </SiteShell>
  );
}

/**
 * Full-width, full-height page: a tinted step or section rail on the left (on top below 768px) and the content beside
 * it, with no centred box or card frame around the whole page.
 */
export function AppSplitShell({ rail, children }: { rail: ReactNode; children: ReactNode }) {
  return (
    <SiteShell workspace fill>
      <div className="flex w-full flex-1 flex-col md:flex-row">
        <aside className="shrink-0 border-b border-app-line bg-app-accent-soft/50 md:w-64 md:border-b-0 md:border-r">
          <div className="md:sticky md:top-16">{rail}</div>
        </aside>
        <div className="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8 lg:px-10">{children}</div>
      </div>
    </SiteShell>
  );
}
