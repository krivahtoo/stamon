import { domainSlug, statusPageRoute } from '$lib/status-domain.js';

/** On a status page domain, render the page at `/`. @type {import('@sveltejs/kit').Reroute} */
export function reroute({ url }) {
  return statusPageRoute(url.pathname, domainSlug());
}
