/**
 * A landing tab's demo session (docs/landing-demo.md): `/demo?session=<id>`
 * shares its server on a channel of the session's own, which its screen,
 * opened in a tab of its own (`/demo/screen?session=<id>`), joins. Two
 * landing tabs have two sessions, so they never hear each other. The
 * landing (app/apps/landing) imports these names too: no imports here.
 */
export const DEMO_SESSION_PARAM = 'session'
const SESSION = /^[\w-]{1,64}$/

/** `?session=<id>`, the landing tab's demo this page belongs to; null if none. */
export function readDemoSession(
  search = window.location.search,
): string | null {
  const session = new URLSearchParams(search).get(DEMO_SESSION_PARAM)
  return session && SESSION.test(session) ? session : null
}

/** The BroadcastChannel the session's demo serves its other tabs on. */
export const demoChannelName = (session: string) => `church-hub-demo:${session}`

/** Held by the landing tab for its life: no other tab takes its session. */
export const demoSessionLockName = (session: string) =>
  `church-hub-demo-session:${session}`
