import type { ReactNode } from "react";
import { SiteShell } from "@/components/site";
import { SITE } from "@/lib/seo";

/** Long-form page (privacy, terms, contact): narrow measure, serif title, plain readable body. */
export function LegalPage({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <SiteShell>
      <article className="mx-auto max-w-3xl px-4 py-10 sm:py-16">
        <h1 className="font-display text-4xl leading-tight text-foreground sm:text-5xl">{title}</h1>
        <p className="mt-3 text-sm text-muted-foreground">Last updated {SITE.updated}</p>
        {intro && <p className="mt-6 text-lg leading-relaxed text-foreground/90">{intro}</p>}
        <div className="mt-8">{children}</div>
      </article>
    </SiteShell>
  );
}

export const H2 = ({ children }: { children: ReactNode }) => (
  <h2 className="mt-10 font-display text-2xl leading-snug text-foreground">{children}</h2>
);
export const P = ({ children }: { children: ReactNode }) => (
  <p className="mt-3 max-w-[68ch] leading-relaxed text-foreground/85">{children}</p>
);
export const UL = ({ items }: { items: ReactNode[] }) => (
  <ul className="mt-3 max-w-[68ch] list-disc space-y-2 pl-5 leading-relaxed text-foreground/85">
    {items.map((t, i) => (
      <li key={i}>{t}</li>
    ))}
  </ul>
);
export const Mail = ({ to }: { to: string }) => (
  <a href={`mailto:${to}`} className="font-semibold text-provider underline underline-offset-2">
    {to}
  </a>
);
export const Phone = () => (
  <a href={`tel:${SITE.phone.tel}`} className="font-semibold text-provider underline underline-offset-2">
    {SITE.phone.display}
  </a>
);
