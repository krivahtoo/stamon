import { describe, expect, it } from 'vitest';
import {
  counts,
  dayLabel,
  endsAt,
  ordered,
  phase,
  progress,
  relative,
  span,
  timeRange
} from './maintenance.js';

// Local times, so the tests pass in any time zone.
const NOW = new Date(2026, 9, 17, 14, 12).getTime();

/**
 * @param {number} id
 * @param {Date} start
 * @param {Date} end
 * @returns {import('./maintenance.js').Window}
 */
const window = (id, start, end) => ({
  id,
  title: `Window ${id}`,
  description: null,
  starts_at: start.toISOString(),
  ends_at: end.toISOString(),
  apply_to_all: false,
  service_ids: []
});

const active = window(1, new Date(2026, 9, 17, 13, 30), new Date(2026, 9, 17, 15, 0));
const soon = window(2, new Date(2026, 9, 19, 2, 0), new Date(2026, 9, 19, 3, 0));
const later = window(3, new Date(2026, 9, 22, 22, 0), new Date(2026, 9, 23, 1, 30));
const recent = window(4, new Date(2026, 9, 14, 9, 0), new Date(2026, 9, 14, 9, 20));
const older = window(5, new Date(2026, 9, 10, 18, 0), new Date(2026, 9, 10, 18, 15));

describe('phase', () => {
  it('is active between the start and the end', () => {
    expect(phase(active, NOW)).toBe('active');
    expect(phase(soon, NOW)).toBe('upcoming');
    expect(phase(recent, NOW)).toBe('past');
  });

  it('starts at the start time and is past at the end time', () => {
    expect(phase(active, Date.parse(active.starts_at))).toBe('active');
    expect(phase(active, Date.parse(active.ends_at))).toBe('past');
  });
});

describe('counts', () => {
  it('counts each phase', () => {
    expect(counts([older, soon, active, later, recent], NOW)).toEqual({
      all: 5,
      active: 1,
      upcoming: 2,
      past: 2
    });
  });
});

describe('ordered', () => {
  it('puts in progress first, then the soonest upcoming, then the most recent past', () => {
    const ids = ordered([older, later, recent, soon, active], NOW).map((w) => w.id);
    expect(ids).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('progress', () => {
  it('is the part of the window that has passed', () => {
    expect(progress(active, NOW)).toBeCloseTo(42 / 90);
    expect(progress(soon, NOW)).toBe(0);
    expect(progress(recent, NOW)).toBe(1);
  });
});

describe('span', () => {
  it('uses minutes, hours, then days', () => {
    expect(span(10_000)).toBe('1m');
    expect(span(48 * 60_000)).toBe('48m');
    expect(span(2 * 3_600_000)).toBe('2h');
    expect(span(130 * 60_000)).toBe('2h 10m');
    expect(span(26 * 3_600_000)).toBe('1 day');
    expect(span(3 * 86_400_000)).toBe('3 days');
  });

  it('rounds to whole hours when asked', () => {
    expect(span(48 * 60_000, true)).toBe('48m');
    expect(span(23 * 60 * 60_000 + 12 * 60_000, true)).toBe('23h');
    expect(span(23 * 60 * 60_000 + 40 * 60_000, true)).toBe('1 day');
  });
});

describe('relative', () => {
  it('says how long is left, until it starts, or since it ended', () => {
    expect(relative(active, NOW)).toBe('48m left');
    expect(relative(later, NOW)).toBe('Starts in 5 days');
    expect(relative(recent, NOW)).toBe('Ended 3 days ago');
    expect(relative(active, Date.parse(active.ends_at) + 83_520_000)).toBe('Ended 23h ago');
  });
});

describe('dayLabel', () => {
  it('names nearby days', () => {
    expect(dayLabel(new Date(2026, 9, 17, 9), NOW, 'en-US')).toBe('Today');
    expect(dayLabel(new Date(2026, 9, 18, 9), NOW, 'en-US')).toBe('Tomorrow');
    expect(dayLabel(new Date(2026, 9, 16, 9), NOW, 'en-US')).toBe('Yesterday');
  });

  it('shows the date, with the year only outside this one', () => {
    expect(dayLabel(new Date(2026, 9, 19, 2), NOW, 'en-US')).toBe('Mon, Oct 19');
    expect(dayLabel(new Date(2025, 9, 18, 9), NOW, 'en-US')).toBe('Sat, Oct 18, 2025');
  });
});

describe('timeRange', () => {
  it('shows the times, and the end date when it ends on another day', () => {
    expect(timeRange(active, 'en-GB')).toBe('13:30 – 15:00');
    expect(timeRange(later, 'en-GB')).toBe('22:00 – 23 Oct, 01:30');
  });
});

describe('endsAt', () => {
  it('shows the time, and the day when it ends on another one', () => {
    expect(endsAt(active, NOW, 'en-GB')).toBe('15:00');
    const overnight = window(8, new Date(2026, 9, 17, 22), new Date(2026, 9, 18, 1, 30));
    expect(endsAt(overnight, NOW, 'en-GB')).toBe('Tomorrow, 01:30');
  });
});
