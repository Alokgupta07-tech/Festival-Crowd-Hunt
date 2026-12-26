/**
 * Build-time switches.
 *
 * `VITE_STATIC=1` marks a build with no server behind it (GitHub Pages, any plain file host). The
 * game itself is entirely client-side, so everything plays; only the shared leaderboard needs a
 * Node process. In a static build the board and the save form are left out instead of asking for an
 * endpoint that is not there, which also keeps the browser console free of a 404.
 */
export const staticBuild = import.meta.env['VITE_STATIC'] === '1';
