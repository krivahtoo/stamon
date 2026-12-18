import { statuses, StatusValue } from '$lib/data/table.js';

/**
 * Helpers for the public status page.
 *
 * @typedef {import('$lib/components/dashboard/tones.js').Tone} Tone
 * @typedef {'operational' | 'degraded' | 'outage' | 'maintenance'} OverallStatus
 * @typedef {{ date: string, uptime: number | null }} DayUptime
 * @typedef {{
 *   name: string,
 *   status: number,
 *   uptime: number | null,
 *   uptime_30d: number | null,
 *   days: DayUptime[]
 * }} PublicService
 */

/** Days of history narrow screens show; wide screens show all of it. */
export const RECENT_DAYS = 30;

/**
 * Whether a day is older than the window narrow screens show.
 * @param {number} index - The day's position, oldest first.
 * @param {number} total - How many days there are.
 */
export const isOlderDay = (index, total) => index < total - RECENT_DAYS;

/** @type {Record<OverallStatus, { title: string, tone: Tone }>} */
const banners = {
  operational: { title: 'All systems operational', tone: 'up' },
  // Some services are down: amber, keeping red for when everything is.
  degraded: { title: 'Some systems are down', tone: 'pending' },
  outage: { title: 'Major outage', tone: 'down' },
  maintenance: { title: 'Maintenance in progress', tone: 'maintenance' }
};

/**
 * The banner at the top of the page, tinted by the worst service state.
 * @param {string} status - The page's overall status.
 * @param {PublicService[]} services
 * @returns {{ title: string, tone: Tone, body: string }}
 */
export function banner(status, services) {
  const { title, tone } = banners[/** @type {OverallStatus} */ (status)] ?? {
    title: status,
    tone: 'neutral'
  };
  const down = services
    .filter((s) => s.status === StatusValue.Down)
    .map((s) => s.name);
  const body =
    down.length === 0 || status === 'outage'
      ? ''
      : `${listNames(down)} ${down.length === 1 ? 'is' : 'are'} down.`;
  return { title, tone, body };
}

/** "a", "a and b", "a, b and c". @param {string[]} names */
function listNames(names) {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * A service's status pill.
 * @param {number} status
 * @returns {{ label: string, tone: Tone }}
 */
export function serviceStatus(status) {
  const found = statuses.find((s) => s.value === status);
  return found ? { label: found.label, tone: found.tone } : { label: 'Unknown', tone: 'neutral' };
}

/**
 * The colour of one day's bar, as in the legend.
 * @param {number | null} uptime
 * @returns {Tone}
 */
export function dayTone(uptime) {
  if (uptime === null) return 'empty';
  if (uptime >= 99.5) return 'up';
  if (uptime >= 95) return 'pending';
  return 'down';
}

/** @type {{ label: string, tone: Tone }[]} */
export const legend = [
  { label: '99.5% or more', tone: 'up' },
  { label: '95–99.5%', tone: 'pending' },
  { label: 'Below 95%', tone: 'down' },
  { label: 'No data', tone: 'empty' }
];

/** @param {number | null} uptime */
export const formatUptime = (uptime) => (uptime === null ? 'No data' : `${uptime.toFixed(2)}%`);

/**
 * "Sat, Oct 19, 02:00 – 03:00", with the end's date only when it differs.
 * @param {string} start
 * @param {string} end
 * @param {string} [locale]
 */
export function formatWindow(start, end, locale) {
  const from = new Date(start);
  const to = new Date(end);
  /** @type {Intl.DateTimeFormatOptions} */
  const day = { weekday: 'short', month: 'short', day: 'numeric' };
  /** @type {Intl.DateTimeFormatOptions} */
  const time = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' };
  const sameDay = from.toDateString() === to.toDateString();
  return `${from.toLocaleString(locale, { ...day, ...time })} – ${to.toLocaleString(
    locale,
    sameDay ? time : { ...day, ...time }
  )}`;
}
