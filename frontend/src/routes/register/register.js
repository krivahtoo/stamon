export const MIN_USERNAME_LEN = 4;
export const MIN_PASSWORD_LEN = 6;

/**
 * The rules a new password must meet, each with whether it does.
 * @param {string} password
 */
export function requirements(password) {
  return [
    { label: `${MIN_PASSWORD_LEN} or more characters`, met: password.length >= MIN_PASSWORD_LEN },
    { label: 'An uppercase letter', met: /[A-Z]/.test(password) },
    { label: 'A number', met: /[0-9]/.test(password) },
    { label: 'A symbol, like ! or #', met: /[^A-Za-z0-9]/.test(password) }
  ];
}

/**
 * What's wrong with each field, if anything.
 * @param {{ username: string, password: string, confirm: string }} form
 */
export function fieldErrors({ username, password, confirm }) {
  return {
    username:
      username.length < MIN_USERNAME_LEN
        ? `Username must be at least ${MIN_USERNAME_LEN} characters.`
        : '',
    password: requirements(password).every((r) => r.met)
      ? ''
      : "The password doesn't meet every rule below.",
    confirm: confirm !== password ? "Passwords don't match." : ''
  };
}
