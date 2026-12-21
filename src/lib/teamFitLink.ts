/**
 * BR-6 — the link from Career Fit's person picker to one person's row in Team fit.
 *
 * The link carries an opaque member id and never a name: a name in a URL lands in
 * browser history, logs and referrers. The id is not a secret and grants nothing;
 * Team fit treats it as untrusted input (it opens a row only when the id is on the
 * roster the page itself loaded) and the server checks every read regardless.
 */
export const TEAM_FIT_MEMBER_PARAM = "member"

/** `base` is the audience's own Team fit route (ROUTES.MANAGER.TEAM_FIT or ROUTES.PRACTITIONER.TEAM_FIT). */
export function teamFitMemberHref(base: string, memberId: string): string {
  return `${base}?${TEAM_FIT_MEMBER_PARAM}=${encodeURIComponent(memberId)}`
}
