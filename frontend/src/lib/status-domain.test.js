import { describe, expect, it } from 'vitest';
import { statusPageRoute } from './status-domain.js';

describe('statusPageRoute', () => {
  it('renders the domain page at the root', () => {
    expect(statusPageRoute('/', 'acme')).toBe('/status/acme/');
  });

  it('leaves other paths and Stamon’s own domain alone', () => {
    expect(statusPageRoute('/services/', 'acme')).toBeUndefined();
    expect(statusPageRoute('/', null)).toBeUndefined();
    expect(statusPageRoute('/', '')).toBeUndefined();
  });
});
