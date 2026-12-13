/**
 * Helpers for the users screen.
 *
 * @typedef {'viewer' | 'editor' | 'admin'} Role
 *
 * @typedef {Object} User
 * @property {number} id
 * @property {string} username
 * @property {Role} role
 * @property {boolean} active
 */

/** @type {{ value: Role, label: string, description: string }[]} */
export const roles = [
  {
    value: 'viewer',
    label: 'Viewer',
    description: 'See services, logs, stats, maintenance, status pages and alert history.'
  },
  {
    value: 'editor',
    label: 'Editor',
    description:
      'Also create, edit, pause and delete monitors, and manage maintenance and status pages.'
  },
  {
    value: 'admin',
    label: 'Admin',
    description: 'Also manage users and notification channels.'
  }
];

/** @param {string} role */
export const roleLabel = (role) => roles.find((r) => r.value === role)?.label ?? role;

/**
 * Two letters for an avatar: the first letters of the first two words of
 * "ops-bot" or "jane doe", else the first two letters of the name.
 * @param {string} username
 */
export function initials(username) {
  const words = username.split(/[\s._-]+/).filter(Boolean);
  const letters = words.length > 1 ? words[0][0] + words[1][0] : username.slice(0, 2);
  return letters.toUpperCase();
}

/**
 * Users with the signed-in one first, then the active ones, then by name.
 * @param {User[]} users
 * @param {number | undefined} me
 */
export function ordered(users, me) {
  return [...users].sort(
    (a, b) =>
      Number(b.id === me) - Number(a.id === me) ||
      Number(b.active) - Number(a.active) ||
      a.username.localeCompare(b.username)
  );
}
