import { Link, type LinkProps } from "@tanstack/react-router";
import { Fragment } from "react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

export type Crumb = {
  label: string;
  /** Omit for anything that isn't a link: the current page, or a section with no page of its own. */
  to?: NonNullable<LinkProps["to"]> | (string & {});
};

/** One line: Home / section / current page. Links are blue, everything else is black. */
export function PageBreadcrumbs({ items }: { items: Crumb[] }) {
  const trail: Crumb[] = [{ label: "Home", to: "/" }, ...items];
  return (
    <Breadcrumb>
      <BreadcrumbList className="gap-1.5 text-xs sm:gap-1.5">
        {trail.map((c, i) => {
          const last = i === trail.length - 1;
          return (
            <Fragment key={`${c.label}-${i}`}>
              <BreadcrumbItem>
                {last ? (
                  <BreadcrumbPage className="font-medium text-foreground">{c.label}</BreadcrumbPage>
                ) : c.to ? (
                  <BreadcrumbLink asChild className="inline-flex min-h-6 items-center text-primary hover:underline">
                    <Link to={c.to as NonNullable<LinkProps["to"]>}>{c.label}</Link>
                  </BreadcrumbLink>
                ) : (
                  <span className="text-foreground">{c.label}</span>
                )}
              </BreadcrumbItem>
              {!last && <BreadcrumbSeparator>/</BreadcrumbSeparator>}
            </Fragment>
          );
        })}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/** Full-width strip that sits directly under the site navbar, above the page content. */
export function BreadcrumbBar({ items }: { items: Crumb[] }) {
  return (
    <div className="border-b border-border bg-neutral-50 dark:bg-card">
      <div className="w-full px-4 py-2 sm:px-8 lg:px-10">
        <PageBreadcrumbs items={items} />
      </div>
    </div>
  );
}
