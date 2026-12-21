/** Single source of truth for the public site identity and per-page SEO tags. */
export const SITE = {
  url: "https://notrap.co",
  name: "NoTrap",
  tagline: "Shared agreements for providers and clients",
  description:
    "NoTrap gives freelancers, agencies and their clients one shared record of scope, files and voice notes, with every change approved before work continues.",
  ogImage: "/og-image.png",
  emails: { hello: "hello@notrap.co", support: "support@notrap.co", privacy: "privacy@notrap.co", legal: "legal@notrap.co" },
  updated: "20 October 2026",
} as const;

type PageSeo = {
  title: string;
  description: string;
  /** Path including the leading slash; used for canonical + og:url. */
  path: string;
  /** Private or transient pages: tell crawlers to stay out and skip the canonical. */
  noindex?: boolean;
  jsonLd?: object;
};

/** Builds the `head()` result for a route: title, description, canonical, Open Graph and Twitter tags. */
export function pageHead({ title, description, path, noindex, jsonLd }: PageSeo) {
  const url = `${SITE.url}${path === "/" ? "" : path}`;
  const image = `${SITE.url}${SITE.ogImage}`;
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:url", content: url },
      { property: "og:site_name", content: SITE.name },
      { property: "og:image", content: image },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: `${SITE.name}: ${SITE.tagline}` },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      { name: "twitter:image", content: image },
      ...(noindex ? [{ name: "robots", content: "noindex, nofollow" }] : []),
    ],
    links: noindex ? [] : [{ rel: "canonical", href: url }],
    scripts: jsonLd ? [{ type: "application/ld+json", children: JSON.stringify(jsonLd) }] : [],
  };
}
