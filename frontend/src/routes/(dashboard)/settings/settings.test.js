import { describe, expect, it } from 'vitest';
import { timezoneLabel, utcOffset } from './settings.js';

describe('utcOffset', () => {
  const winter = new Date('2026-01-15T12:00:00Z');
  const summer = new Date('2026-07-15T12:00:00Z');

  it('gives the offset at the given time', () => {
    expect(utcOffset('Africa/Nairobi', winter)).toBe('UTC+03:00');
    expect(utcOffset('America/New_York', winter)).toBe('UTC-05:00');
    expect(utcOffset('America/New_York', summer)).toBe('UTC-04:00');
    expect(utcOffset('Asia/Kolkata', winter)).toBe('UTC+05:30');
  });

  it('writes zero as +00:00', () => {
    expect(utcOffset('UTC', winter)).toBe('UTC+00:00');
  });
});

describe('timezoneLabel', () => {
  it('puts the offset after the name', () => {
    expect(timezoneLabel('Africa/Nairobi', new Date('2026-01-15T12:00:00Z'))).toBe(
      'Africa/Nairobi (UTC+03:00)'
    );
  });
});
