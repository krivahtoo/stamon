import { describe, expect, it } from 'vitest';
import { StatusValue } from '$lib/data/table.js';
import {
  banner,
  dayTone,
  formatUptime,
  formatWindow,
  isOlderDay,
  serviceStatus
} from './status-page.js';

/**
 * @param {string} name
 * @param {number} status
 */
const service = (name, status) => ({ name, status, uptime: 100, uptime_30d: 100, days: [] });

describe('banner', () => {
  it('is green with no body when everything is up', () => {
    expect(banner('operational', [service('api', StatusValue.Up)])).toEqual({
      title: 'All systems operational',
      tone: 'up',
      body: ''
    });
  });

  it('names the services that are down', () => {
    const one = banner('degraded', [
      service('api', StatusValue.Down),
      service('web', StatusValue.Up)
    ]);
    expect(one).toEqual({ title: 'Some systems are down', tone: 'pending', body: 'api is down.' });

    const three = banner('degraded', [
      service('api', StatusValue.Down),
      service('web', StatusValue.Failed),
      service('db', StatusValue.Down),
      service('dns', StatusValue.Up)
    ]);
    expect(three.body).toBe('api, web and db are down.');
  });

  it('is red without naming services in a major outage', () => {
    expect(banner('outage', [service('api', StatusValue.Down)])).toEqual({
      title: 'Major outage',
      tone: 'down',
      body: ''
    });
  });

  it('shows an unknown status as it is', () => {
    expect(banner('weird', []).tone).toBe('neutral');
  });
});

describe('serviceStatus', () => {
  it('maps a status to its pill', () => {
    expect(serviceStatus(StatusValue.Maintenance)).toEqual({
      label: 'Maintenance',
      tone: 'maintenance'
    });
    expect(serviceStatus(99)).toEqual({ label: 'Unknown', tone: 'neutral' });
  });
});

describe('dayTone', () => {
  it('follows the legend thresholds', () => {
    expect(dayTone(null)).toBe('empty');
    expect(dayTone(100)).toBe('up');
    expect(dayTone(99.5)).toBe('up');
    expect(dayTone(99.4)).toBe('pending');
    expect(dayTone(95)).toBe('pending');
    expect(dayTone(94.9)).toBe('down');
  });
});

describe('formatUptime', () => {
  it('always shows two decimals', () => {
    expect(formatUptime(100)).toBe('100.00%');
    expect(formatUptime(97.918)).toBe('97.92%');
    expect(formatUptime(null)).toBe('No data');
  });
});

describe('formatWindow', () => {
  it('leaves out the end date on the same day', () => {
    const text = formatWindow('2026-10-19T02:00:00', '2026-10-19T03:00:00', 'en-US');
    expect(text).toBe('Mon, Oct 19, 02:00 – 03:00');
  });

  it('shows the end date when it is another day', () => {
    const text = formatWindow('2026-10-19T23:00:00', '2026-10-20T01:00:00', 'en-US');
    expect(text).toBe('Mon, Oct 19, 23:00 – Tue, Oct 20, 01:00');
  });
});

describe('isOlderDay', () => {
  it('marks the days before the last 30 of 60', () => {
    expect(isOlderDay(0, 60)).toBe(true);
    expect(isOlderDay(29, 60)).toBe(true);
    expect(isOlderDay(30, 60)).toBe(false);
    expect(isOlderDay(59, 60)).toBe(false);
  });

  it('keeps every day when there are 30 or fewer', () => {
    expect(isOlderDay(0, 30)).toBe(false);
    expect(isOlderDay(0, 10)).toBe(false);
  });
});
