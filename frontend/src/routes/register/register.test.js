import { describe, expect, it } from 'vitest';
import { fieldErrors, requirements } from './register.js';

describe('requirements', () => {
  /** @param {string} password */
  const met = (password) => requirements(password).map((r) => r.met);

  it('checks length, an uppercase letter, a number and a symbol', () => {
    expect(met('')).toEqual([false, false, false, false]);
    expect(met('abcdef')).toEqual([true, false, false, false]);
    expect(met('Abc1')).toEqual([false, true, true, false]);
    expect(met('Abcde1!')).toEqual([true, true, true, true]);
  });
});

describe('fieldErrors', () => {
  it('passes a good form', () => {
    expect(fieldErrors({ username: 'admin', password: 'Abcde1!', confirm: 'Abcde1!' })).toEqual({
      username: '',
      password: '',
      confirm: ''
    });
  });

  it('flags a short username, a weak password and a mismatch', () => {
    const errors = fieldErrors({ username: 'adm', password: 'abc', confirm: 'abd' });
    expect(errors.username).toBe('Username must be at least 4 characters.');
    expect(errors.password).not.toBe('');
    expect(errors.confirm).toBe("Passwords don't match.");
  });
});
