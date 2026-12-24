import { statuses, StatusValue } from '$lib/data/table.js';

/**
 * Helpers for the status pages screen.
 *
 * @typedef {Object} StatusPage
 * @property {number} id
 * @property {string} slug
 * @property {string} title
 * @property {string | null} description
 * @property {boolean} published
 * @property {string | null} domain - A host name serving the page at its root.
 * @property {number[]} service_ids - In display order.
 *
 * @typedef {{ id: number, name: string, active: boolean, last_status: number }} PageService
 * @typedef {import('$lib/components/dashboard/tones.js').Tone} Tone
 */

/**
 * A slug from a title: "Acme Status!" becomes "acme-status".
 * @param {string} text
 */
export function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

/** @param {string} slug */
export const publicPath = (slug) => `/status/${slug}`;

/** The page's address on its own domain. @param {string} domain */
export const domainUrl = (domain) => `https://${domain}/`;

/**
 * A service's status on a card: its last check, or Paused.
 * @param {PageService} service
 * @returns {{ label: string, tone: Tone }}
 */
export function serviceStatus(service) {
  if (!service.active) return { label: 'Paused', tone: 'neutral' };
  const status = statuses.find((s) => s.value === service.last_status);
  return status
    ? { label: status.label, tone: status.tone }
    : { label: 'Pending', tone: 'pending' };
}

/**
 * How a page's services are doing overall. Paused services don't count.
 * @param {PageService[]} services
 * @returns {{ label: string, tone: Tone }}
 */
export function overall(services) {
  const checked = services.filter((s) => s.active).map((s) => s.last_status);
  if (checked.some((s) => s === StatusValue.Down || s === StatusValue.Failed)) {
    return { label: 'Some systems are down', tone: 'down' };
  }
  if (checked.some((s) => s === StatusValue.Pending)) {
    return { label: 'Some systems are pending', tone: 'pending' };
  }
  if (checked.some((s) => s === StatusValue.Maintenance)) {
    return { label: 'Some systems are under maintenance', tone: 'maintenance' };
  }
  return { label: 'All systems operational', tone: 'up' };
}

/**
 * Move the item at `index` one place up (-1) or down (1).
 * @template T
 * @param {T[]} items
 * @param {number} index
 * @param {-1 | 1} step
 * @returns {T[]}
 */
export function move(items, index, step) {
  const to = index + step;
  if (to < 0 || to >= items.length) return items;
  const result = [...items];
  [result[index], result[to]] = [result[to], result[index]];
  return result;
}
