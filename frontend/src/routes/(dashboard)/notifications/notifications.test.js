import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { eventOf, failing, latestByChannel, middle, targetOf, when } from './notifications.js';

/**
 * @param {number} id
 * @param {number | null} channel_id
 * @param {'sent' | 'failed'} status
 * @returns {import('./notifications.js').Delivery}
 */
const delivery = (id, channel_id, status) => ({
  id,
  channel_id,
  service_name: 'api',
  channel_name: `Channel ${channel_id}`,
  title: 'api is down',
  message: null,
  status,
  error: status === 'failed' ? 'HTTP 502' : null,
  sent_at: new Date(2026, 9, 17, 14, 2).toISOString()
});

/**
 * @param {number} id
 * @param {boolean} active
 * @returns {import('./notifications.js').ChannelSummary}
 */
const channel = (id, active = true) => ({
  id,
  name: `Channel ${id}`,
  active,
  apply_to_all: false,
  channel_type: 'webhook'
});

describe('eventOf', () => {
  it('reads the event from the alert title', () => {
    expect(eventOf('postgres-primary is down')).toEqual({ label: 'Down', tone: 'down' });
    expect(eventOf('marketing-site is back up')).toEqual({ label: 'Recovered', tone: 'up' });
    expect(eventOf('Test alert')).toEqual({ label: 'Test', tone: 'neutral' });
    expect(eventOf('Something else')).toBeNull();
  });
});

describe('middle', () => {
  it('cuts long text in the middle', () => {
    expect(middle('short')).toBe('short');
    expect(middle('abcdefghij', 5)).toBe('ab…ij');
  });
});

describe('targetOf', () => {
  it('hides the token in chat webhooks', () => {
    expect(
      targetOf({
        type: 'slack',
        webhook_url: 'https://hooks.slack.com/services/T0412/B0789/secret'
      })
    ).toBe('hooks.slack.com/services/T04…/B07…');
    expect(
      targetOf({ type: 'discord', webhook_url: 'https://discord.com/api/webhooks/123456/token' })
    ).toBe('discord.com/api/webhooks/123…');
  });

  it('drops the query string from webhooks', () => {
    expect(targetOf({ type: 'webhook', url: 'https://hooks.acme.dev/stamon?key=secret' })).toBe(
      'hooks.acme.dev/stamon'
    );
  });

  it('hides credentials and later path segments in webhooks', () => {
    expect(targetOf({ type: 'webhook', url: 'https://u:p@hooks.acme.dev/stamon/abc123' })).toBe(
      'hooks.acme.dev/stamon/…'
    );
    expect(targetOf({ type: 'webhook', url: 'not a url' })).toBe('');
  });

  it('shows the topic, chat or recipients', () => {
    expect(targetOf({ type: 'ntfy', server_url: 'https://ntfy.sh/', topic: 'acme-oncall' })).toBe(
      'ntfy.sh/acme-oncall'
    );
    expect(targetOf({ type: 'telegram', bot_token: 'secret', chat_id: '-100123' })).toBe(
      'Chat -100123'
    );
    expect(targetOf({ type: 'email', to: ['ops@acme.dev', 'sre@acme.dev'] })).toBe(
      'ops@acme.dev, sre@acme.dev'
    );
  });

  it('is empty for a bad URL or an unknown type', () => {
    expect(targetOf({ type: 'slack', webhook_url: 'not a url' })).toBe('');
    expect(targetOf({ type: 'pager' })).toBe('');
  });
});

describe('latestByChannel and failing', () => {
  // Newest first, like the API.
  const history = [
    delivery(5, 1, 'sent'),
    delivery(4, 2, 'failed'),
    delivery(3, 1, 'failed'),
    delivery(2, null, 'failed'),
    delivery(1, 3, 'failed')
  ];
  const latest = latestByChannel(history);

  it('keeps the newest delivery for each channel', () => {
    expect(latest.get(1)?.id).toBe(5);
    expect(latest.get(2)?.id).toBe(4);
    expect(latest.has(4)).toBe(false);
  });

  it('lists active channels whose last delivery failed', () => {
    const result = failing([channel(1), channel(2), channel(3, false)], latest);
    expect(result.map((r) => r.channel.id)).toEqual([2]);
    expect(result[0].delivery.id).toBe(4);
  });
});

describe('when', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 17, 15, 0));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('names today and yesterday', () => {
    expect(when(new Date(2026, 9, 17, 14, 10, 31), { seconds: true })).toBe('Today, 14:10:31');
    expect(when(new Date(2026, 9, 16, 22, 47), { lower: true })).toBe('yesterday, 22:47');
    expect(when(new Date(2026, 9, 14, 9, 12))).toBe('Oct 14, 09:12');
  });
});
