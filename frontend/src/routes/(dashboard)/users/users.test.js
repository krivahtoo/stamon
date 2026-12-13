import { describe, expect, it } from 'vitest';
import { initials, ordered, roleLabel } from './users.js';

describe('initials', () => {
  it('uses two words, or the first two letters', () => {
    expect(initials('noah')).toBe('NO');
    expect(initials('ops-bot')).toBe('OB');
    expect(initials('jane doe')).toBe('JD');
    expect(initials('k')).toBe('K');
  });
});

describe('roleLabel', () => {
  it('names the role', () => {
    expect(roleLabel('editor')).toBe('Editor');
    expect(roleLabel('owner')).toBe('owner');
  });
});

describe('ordered', () => {
  /**
   * @param {number} id
   * @param {string} username
   * @param {boolean} [active]
   * @returns {import('./users.js').User}
   */
  const user = (id, username, active = true) => ({ id, username, role: 'viewer', active });

  it('puts you first, then active users by name, then deactivated ones', () => {
    const users = [user(1, 'kevin', false), user(2, 'brian'), user(3, 'noah'), user(4, 'amina')];
    expect(ordered(users, 3).map((u) => u.username)).toEqual(['noah', 'amina', 'brian', 'kevin']);
  });
});
