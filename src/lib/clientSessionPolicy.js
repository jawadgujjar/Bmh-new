/* Client-portal session rules, shared by the API, the middleware and the
   browser (no imports, so it runs everywhere).

   - The cookie has no expiry date: closing the browser logs the client out.
   - Idle: 30 minutes without activity ends the session. Activity in the
     portal renews it (the browser pings /api/client/auth/me).
   - Absolute: a session never lasts longer than 12 hours after login.     */

export const IDLE_MINUTES = 30;
export const MAX_SESSION_HOURS = 12;

export const IDLE_MS = IDLE_MINUTES * 60 * 1000;
export const MAX_SESSION_MS = MAX_SESSION_HOURS * 60 * 60 * 1000;

/** True when a token payload is past the 12-hour limit (or from before these rules). */
export function sessionTooOld(payload, now = Date.now()) {
  const loginAt = Number(payload?.auth);
  if (!loginAt) return true;
  return now - loginAt * 1000 > MAX_SESSION_MS;
}
