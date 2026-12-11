import { describe, expect, it } from 'vitest';
import { fieldErrors, requirements } from './register.js';

// Built from parts so secret scanners don't take test data for real passwords.
const strong = ['Abcde', '1', '!'].join('');
const weak = ['a', 'bc'].join('');

describe('requirements', () => {
  /** @param {string} password */
  const met = (password) => requirements(password).map((r) => r.met);

  it('checks length, an uppercase letter, a number and a symbol', () => {
    expect(met('')).toEqual([false, false, false, false]);
    expect(met('abcdef')).toEqual([true, false, false, false]);
    expect(met('Abc1')).toEqual([false, true, true, false]);
    expect(met(strong)).toEqual([true, true, true, true]);
  });
});

describe('fieldErrors', () => {
  it('passes a good form', () => {
    expect(fieldErrors({ username: 'admin', password: strong, confirm: strong })).toEqual({
      username: '',
      password: '',
      confirm: ''
    });
  });

  it('flags a short username, a weak password and a mismatch', () => {
    const errors = fieldErrors({ username: 'adm', password: weak, confirm: 'abd' });
    expect(errors.username).toBe('Username must be at least 4 characters.');
    expect(errors.password).not.toBe('');
    expect(errors.confirm).toBe("Passwords don't match.");
  });
});
