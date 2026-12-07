import { CURRENT_BACKEND_URL } from './currentBackendUrl'
import { joinChurch } from './joinChurch'

const BASE = import.meta.env.BASE_URL
const PENDING_KEY = 'church-hub-web-sign-in'
/** The web sign-in's own page: where Google sends the browser back. */
export const LOGIN_PATH = `${BASE}login`

/** A church the signed-in account may open, and as whom. */
export interface MemberChurch {
  churchId: string
  name: string
  slug: string | null
  userName: string
}

export type SignInReturn =
  | { kind: 'signedIn'; ticket: string; slug: string | null }
  | { kind: 'failed'; error: string }

/**
 * Sends the browser to the Google sign-in (the backend's, the one the
 * church PC's owner uses); it comes back to /login. `slug`: the church it
 * was started from, opened at once when the account is one of its users.
 */
export function startWebSignIn(slug: string | null): void {
  const nonce = crypto.randomUUID()
  sessionStorage.setItem(PENDING_KEY, JSON.stringify({ nonce, slug }))
  const url = new URL(`${CURRENT_BACKEND_URL}/sync/owner/sign-in`)
  url.searchParams.set('returnUrl', `${window.location.origin}${LOGIN_PATH}`)
  url.searchParams.set('nonce', nonce)
  window.location.assign(url.toString())
}

/**
 * Where the backend put the sign-in's answer: the fragment on a public host
 * (no server log sees the ticket), the query on a loopback one (the
 * backend can't tell a local web app from the PC's own receiver).
 */
function signInParams(): URLSearchParams {
  const fragment = new URLSearchParams(window.location.hash.slice(1))
  return fragment.has('nonce')
    ? fragment
    : new URLSearchParams(window.location.search)
}

/**
 * The sign-in's answer, checked against the nonce this browser started it
 * with; null when the page wasn't opened by a sign-in.
 */
export function readSignInReturn(): SignInReturn | null {
  const params = signInParams()
  if (!params.has('nonce')) return null
  window.history.replaceState(null, '', LOGIN_PATH)
  const pending = JSON.parse(sessionStorage.getItem(PENDING_KEY) ?? 'null') as {
    nonce: string
    slug: string | null
  } | null
  sessionStorage.removeItem(PENDING_KEY)
  if (!pending || pending.nonce !== params.get('nonce')) {
    return { kind: 'failed', error: 'unknown_sign_in' }
  }
  const ticket = params.get('ticket')
  if (!ticket) return { kind: 'failed', error: params.get('error') ?? 'failed' }
  return { kind: 'signedIn', ticket, slug: pending.slug }
}

async function memberRequest<T>(
  ticket: string,
  path: string,
  method = 'GET',
): Promise<T> {
  const response = await fetch(`${CURRENT_BACKEND_URL}/sync/member${path}`, {
    method,
    headers: { Authorization: `Bearer ${ticket}` },
  })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.code ?? `status_${response.status}`)
  return body as T
}

/** The churches where the signed-in account is a user (or the owner). */
export function fetchMemberChurches(
  ticket: string,
): Promise<{ email: string; churches: MemberChurch[] }> {
  return memberRequest(ticket, '/churches')
}

/**
 * Opens a church in this browser as the account's user: a device of its
 * own, joined as a join link would join it, then the app.
 */
export async function openMemberChurch(
  ticket: string,
  churchId: string,
): Promise<void> {
  const device = await memberRequest<{ token: string }>(
    ticket,
    `/churches/${encodeURIComponent(churchId)}/devices`,
    'POST',
  )
  await joinChurch({
    serviceUrl: CURRENT_BACKEND_URL,
    churchId,
    token: device.token,
    pcSignalId: null,
    relayUrl: CURRENT_BACKEND_URL,
  })
  window.location.replace(BASE)
}
