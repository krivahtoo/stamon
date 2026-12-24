import { describe, expect, it } from 'vitest';
import { StatusValue } from '$lib/data/table.js';
import { domainUrl, move, overall, publicPath, serviceStatus, slugify } from './status-pages.js';

/**
 * @param {number} last_status
 * @param {boolean} [active]
 */
const service = (last_status, active = true) => ({ id: 1, name: 'api', active, last_status });

describe('slugify', () => {
  it('makes a lowercase, dashed slug', () => {
    expect(slugify('Acme Status!')).toBe('acme-status');
    expect(slugify('  --Internal   tools-- ')).toBe('internal-tools');
  });
});

describe('publicPath', () => {
  it('is under /status', () => {
    expect(publicPath('acme')).toBe('/status/acme');
  });
});

describe('domainUrl', () => {
  it('is the root of the domain over HTTPS', () => {
    expect(domainUrl('status.example.com')).toBe('https://status.example.com/');
  });
});

describe('serviceStatus', () => {
  it('uses the last check, or Paused', () => {
    expect(serviceStatus(service(StatusValue.Down))).toEqual({ label: 'Down', tone: 'down' });
    expect(serviceStatus(service(StatusValue.Down, false))).toEqual({
      label: 'Paused',
      tone: 'neutral'
    });
  });
});

describe('overall', () => {
  it('reports the worst status of the checked services', () => {
    expect(overall([service(StatusValue.Up), service(StatusValue.Failed)]).label).toBe(
      'Some systems are down'
    );
    expect(overall([service(StatusValue.Up), service(StatusValue.Pending)]).label).toBe(
      'Some systems are pending'
    );
    expect(overall([service(StatusValue.Maintenance)]).label).toBe(
      'Some systems are under maintenance'
    );
    expect(overall([service(StatusValue.Up), service(StatusValue.Down, false)]).label).toBe(
      'All systems operational'
    );
  });
});

describe('move', () => {
  it('swaps an item with its neighbour', () => {
    expect(move([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(move([1, 2, 3], 2, -1)).toEqual([1, 3, 2]);
  });

  it('leaves the ends alone', () => {
    expect(move([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(move([1, 2, 3], 2, 1)).toEqual([1, 2, 3]);
  });
});
