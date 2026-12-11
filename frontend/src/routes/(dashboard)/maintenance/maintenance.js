/**
 * Maintenance window logic for the maintenance page. Times are shown in the
 * browser's time zone, the same one the date and time picker uses.
 *
 * @typedef {Object} Window
 * @property {number} id
 * @property {string} title
 * @property {string | null} description
 * @property {string} starts_at
 * @property {string} ends_at
 * @property {boolean} apply_to_all
 * @property {number[]} service_ids
 *
 * @typedef {'active' | 'upcoming' | 'past'} Phase
 *
 * What the create and edit requests send.
 * @typedef {Object} Body
 * @property {string} title
 * @property {string} description
 * @property {string} starts_at
 * @property {string} ends_at
 * @property {boolean} apply_to_all
 * @property {number[]} service_ids
 */

const MINUTE = 60_000;

/** @type {Record<Phase, import('$lib/components/dashboard/tones.js').Tone>} */
export const phaseTone = { active: 'maintenance', upcoming: 'accent', past: 'neutral' };

/** @type {Record<Phase, string>} */
export const phaseLabel = { active: 'In progress', upcoming: 'Upcoming', past: 'Past' };

/**
 * @param {Window} window
 * @param {number} now
 * @returns {Phase}
 */
export function phase(window, now) {
  if (Date.parse(window.ends_at) <= now) return 'past';
  if (Date.parse(window.starts_at) <= now) return 'active';
  return 'upcoming';
}

/**
 * How many windows are in each phase.
 * @param {Window[]} windows
 * @param {number} now
 */
export function counts(windows, now) {
  const result = { all: windows.length, active: 0, upcoming: 0, past: 0 };
  for (const window of windows) result[phase(window, now)]++;
  return result;
}

/**
 * In progress first, then upcoming with the soonest first, then past with the
 * most recent first.
 * @param {Window[]} windows
 * @param {number} now
 */
export function ordered(windows, now) {
  const rank = { active: 0, upcoming: 1, past: 2 };
  return [...windows].sort((a, b) => {
    const pa = phase(a, now);
    const pb = phase(b, now);
    if (pa !== pb) return rank[pa] - rank[pb];
    if (pa === 'past') return Date.parse(b.ends_at) - Date.parse(a.ends_at);
    return Date.parse(a.starts_at) - Date.parse(b.starts_at);
  });
}

/**
 * How much of a window has passed, from 0 to 1.
 * @param {Window} window
 * @param {number} now
 */
export function progress(window, now) {
  const start = Date.parse(window.starts_at);
  const length = Date.parse(window.ends_at) - start;
  if (length <= 0) return 1;
  return Math.min(Math.max((now - start) / length, 0), 1);
}

/**
 * A length of time: "48m", "2h", "2h 10m", "1 day" or "3 days".
 * @param {number} ms
 * @param {boolean} [wholeHours] - Round "2h 10m" to "2h".
 */
export function span(ms, wholeHours = false) {
  const minutes = Math.max(1, Math.round(ms / MINUTE));
  if (minutes < 60) return `${minutes}m`;
  if (wholeHours && Math.round(minutes / 60) < 24) return `${Math.round(minutes / 60)}h`;
  if (!wholeHours && minutes < 24 * 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  const days = Math.round(minutes / (24 * 60));
  return days === 1 ? '1 day' : `${days} days`;
}

/**
 * "48m left", "Starts in 2 days" or "Ended 3 days ago".
 * @param {Window} window
 * @param {number} now
 */
export function relative(window, now) {
  switch (phase(window, now)) {
    case 'active':
      return `${span(Date.parse(window.ends_at) - now)} left`;
    case 'upcoming':
      return `Starts in ${span(Date.parse(window.starts_at) - now)}`;
    case 'past':
      return `Ended ${span(now - Date.parse(window.ends_at), true)} ago`;
  }
}

/**
 * @param {Date} a
 * @param {Date} b
 */
const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

/**
 * @param {Date} date
 * @param {number} days
 */
const addDays = (date, days) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/**
 * A day: "Today", "Tomorrow", "Yesterday", "Sat, Oct 19", or
 * "Sat, Oct 19, 2025" outside this year.
 * @param {Date} date
 * @param {number} now
 * @param {string} [locale] - The browser's when left out.
 */
export function dayLabel(date, now, locale) {
  const today = new Date(now);
  if (sameDay(date, today)) return 'Today';
  if (sameDay(date, addDays(today, 1))) return 'Tomorrow';
  if (sameDay(date, addDays(today, -1))) return 'Yesterday';
  return date.toLocaleDateString(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric'
  });
}

/**
 * The time of day, "13:30" or "1:30 PM" depending on the locale.
 * @param {Date} date
 * @param {string} [locale]
 */
export const timeOfDay = (date, locale) =>
  date.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });

/**
 * "13:30 – 15:00", with the end's date when it ends on another day:
 * "22:00 – Oct 23, 01:30".
 * @param {Window} window
 * @param {string} [locale]
 */
export function timeRange(window, locale) {
  const start = new Date(window.starts_at);
  const end = new Date(window.ends_at);
  const endText = sameDay(start, end)
    ? timeOfDay(end, locale)
    : `${end.toLocaleDateString(locale, { month: 'short', day: 'numeric' })}, ${timeOfDay(end, locale)}`;
  return `${timeOfDay(start, locale)} – ${endText}`;
}

/**
 * When an in-progress window ends: "15:00" today, otherwise with the day,
 * "Tomorrow, 01:30" or "Fri, Oct 23, 01:30".
 * @param {Window} window
 * @param {number} now
 * @param {string} [locale]
 */
export function endsAt(window, now, locale) {
  const end = new Date(window.ends_at);
  const time = timeOfDay(end, locale);
  return sameDay(end, new Date(now)) ? time : `${dayLabel(end, now, locale)}, ${time}`;
}
