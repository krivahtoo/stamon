/**
 * Status pages on their own domain. Stamon serves such a domain's `/` with a
 * meta tag naming the page's slug, and the app renders that page there.
 */

/** The meta tag Stamon adds to the app shell on a status page domain. */
export const SLUG_META = 'stamon-status-page';

/**
 * The route to render instead of `pathname`, if any.
 * @param {string} pathname
 * @param {string | null | undefined} slug - From the meta tag; absent on Stamon's own domain.
 * @returns {string | undefined}
 */
export function statusPageRoute(pathname, slug) {
  if (pathname === '/' && slug) return `/status/${slug}/`;
  return undefined;
}

/** The slug of the page this domain serves, if it is a status page domain. */
export function domainSlug() {
  if (typeof document === 'undefined') return null;
  return document.querySelector(`meta[name="${SLUG_META}"]`)?.getAttribute('content') ?? null;
}
