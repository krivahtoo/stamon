/**
 * A timezone's current UTC offset, like "UTC+03:00".
 * @param {string} timeZone
 * @param {Date} [at]
 */
export function utcOffset(timeZone, at = new Date()) {
  const part = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(at)
    .find((p) => p.type === 'timeZoneName');
  // "GMT" alone means no offset.
  const offset = part?.value.replace(/^GMT/, '') || '+00:00';
  return `UTC${offset}`;
}

/**
 * The timezone select's label, like "Africa/Nairobi (UTC+03:00)".
 * @param {string} timeZone
 * @param {Date} [at]
 */
export const timezoneLabel = (timeZone, at) => `${timeZone} (${utcOffset(timeZone, at)})`;
