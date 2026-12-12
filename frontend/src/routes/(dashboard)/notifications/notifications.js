import { format, isToday, isYesterday } from 'date-fns';

/**
 * Helpers for the notifications page. Times are in the browser's time zone.
 *
 * @typedef {Object} ChannelSummary
 * @property {number} id
 * @property {string} name
 * @property {boolean} active
 * @property {boolean} apply_to_all
 * @property {string} channel_type
 *
 * @typedef {Object} Delivery
 * @property {number} id
 * @property {number | null} channel_id
 * @property {string | null} service_name
 * @property {string | null} channel_name
 * @property {string} title
 * @property {string | null} message
 * @property {'sent' | 'failed'} status
 * @property {string | null} error
 * @property {string} sent_at
 *
 * @typedef {import('$lib/components/dashboard/tones.js').Tone} Tone
 */

/** @type {Record<string, string>} */
export const typeLabels = {
  webhook: 'Webhook',
  slack: 'Slack',
  discord: 'Discord',
  telegram: 'Telegram',
  ntfy: 'ntfy',
  email: 'Email (SMTP)'
};

/** @param {string} type */
export const typeLabel = (type) => typeLabels[type] ?? type;

/**
 * What an alert was about, from its title: "api is down", "api is back up"
 * or "Test alert". `null` for a title it doesn't know.
 * @param {string} title
 * @returns {{ label: string, tone: Tone } | null}
 */
export function eventOf(title) {
  if (/ is down$/i.test(title)) return { label: 'Down', tone: 'down' };
  if (/ is back up$/i.test(title)) return { label: 'Recovered', tone: 'up' };
  if (/^test alert$/i.test(title)) return { label: 'Test', tone: 'neutral' };
  return null;
}

/**
 * Shorten `text` to `max` characters by cutting out its middle.
 * @param {string} text
 * @param {number} [max]
 */
export function middle(text, max = 40) {
  if (text.length <= max) return text;
  const keep = max - 1;
  return `${text.slice(0, Math.ceil(keep / 2))}…${text.slice(-Math.floor(keep / 2))}`;
}

/**
 * A chat webhook URL without the secret: the host, the plain path words, the
 * start of each ID, and no token. `hooks.slack.com/services/T04…/B07…`
 * @param {string} url
 */
function chatWebhook(url) {
  try {
    const { host, pathname } = new URL(url);
    const parts = pathname.split('/').filter(Boolean).slice(0, -1);
    const shown = parts.map((part) => (/^[a-z]+$/i.test(part) ? part : `${part.slice(0, 3)}…`));
    return [host, ...shown].join('/');
  } catch {
    return '';
  }
}

/**
 * A generic webhook URL without credentials: the host and the first path
 * segment, since any later segment may be a token. `hooks.acme.dev/stamon/…`
 * @param {string} url
 */
function genericWebhook(url) {
  try {
    // `host` leaves out any `user:password@`, and the query and hash.
    const { host, pathname } = new URL(url);
    const [first, ...rest] = pathname.split('/').filter(Boolean);
    return middle([host, first, rest.length ? '…' : ''].filter(Boolean).join('/'));
  } catch {
    return '';
  }
}

/**
 * Where a channel sends alerts, safe to show: no tokens, passwords or query
 * strings. Empty when there's nothing to show.
 * @param {Record<string, any>} config
 */
export function targetOf(config) {
  switch (config.type) {
    case 'webhook':
      return genericWebhook(config.url ?? '');
    case 'slack':
    case 'discord':
      return chatWebhook(config.webhook_url ?? '');
    case 'telegram':
      return config.chat_id ? `Chat ${config.chat_id}` : '';
    case 'ntfy': {
      const server = String(config.server_url ?? '')
        .replace(/^https?:\/\//, '')
        .replace(/\/$/, '');
      return middle(`${server}/${config.topic ?? ''}`);
    }
    case 'email':
      return middle((config.to ?? []).join(', '));
    default:
      return '';
  }
}

/**
 * Each channel's most recent delivery, by channel ID.
 * @param {Delivery[]} history - Newest first, as the API sends it.
 */
export function latestByChannel(history) {
  /** @type {Map<number, Delivery>} */
  const latest = new Map();
  for (const delivery of history) {
    if (delivery.channel_id !== null && !latest.has(delivery.channel_id)) {
      latest.set(delivery.channel_id, delivery);
    }
  }
  return latest;
}

/**
 * Active channels whose most recent delivery failed, with that delivery.
 * @param {ChannelSummary[]} channels
 * @param {Map<number, Delivery>} latest
 */
export function failing(channels, latest) {
  return channels.flatMap((channel) => {
    const delivery = latest.get(channel.id);
    return channel.active && delivery?.status === 'failed' ? [{ channel, delivery }] : [];
  });
}

/**
 * "Today, 14:10", "Yesterday, 22:47" or "Oct 14, 09:12".
 * @param {string | Date} time
 * @param {{ seconds?: boolean, lower?: boolean }} [options] - Add seconds; lowercase "today" and "yesterday".
 */
export function when(time, { seconds = false, lower = false } = {}) {
  const clock = format(time, seconds ? 'HH:mm:ss' : 'HH:mm');
  if (isToday(time)) return `${lower ? 'today' : 'Today'}, ${clock}`;
  if (isYesterday(time)) return `${lower ? 'yesterday' : 'Yesterday'}, ${clock}`;
  return `${format(time, 'MMM d')}, ${clock}`;
}
