/** Link schemes the scope editor will store. Anything else (javascript:, data:, file:, ...) is refused. */
const ALLOWED_PROTOCOLS = new Set(["http:", "https:", "mailto:"]);

export const LINK_ERROR = "Only http, https and mailto links are allowed.";

/**
 * Turn what someone typed into a link target we are willing to store, or `null`.
 * "example.com" becomes "https://example.com/"; only http(s) and mailto survive; anything with a scheme
 * outside that list, or with whitespace/control characters (the `java\nscript:` trick), is rejected.
 */
export function normalizeLinkUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000- \u007f-\u009f]/.test(raw)) return null;

  // "localhost:3000/x" looks like a scheme but is a host and port.
  const hostAndPort = /^[^/\s:?#]+:\d+(?:[/?#]|$)/.test(raw);
  const hasScheme = /^[a-z][a-z0-9+.-]*:/i.test(raw) && !hostAndPort;

  let url: URL;
  try {
    url = new URL(hasScheme ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (!ALLOWED_PROTOCOLS.has(url.protocol)) return null;

  if (url.protocol === "mailto:") return url.pathname ? url.href : null;
  const host = url.hostname;
  if (!host) return null;
  // A bare word ("foo") is more likely a typo than a site.
  if (!hasScheme && !host.includes(".") && host !== "localhost") return null;
  return url.href;
}

/** What the Link extension may render or paste: an absolute http(s)/mailto URL only. */
export const isSafeHref = (href: string): boolean =>
  /^(?:https?:|mailto:)/i.test(href.trim()) && normalizeLinkUrl(href) !== null;
