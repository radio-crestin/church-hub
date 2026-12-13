import { isDemoPage } from '~/features/demo/demoPaths'
import { CURRENT_BACKEND_URL } from './currentBackendUrl'
import { rememberSuperAdmin } from './superAdminHint'

/** The signed-in account, and the ticket the member routes take (an hour). */
export interface WebSession {
  email: string
  superAdmin: boolean
  ticket: string
  /** Unix seconds. */
  expiresAt: number
  /** When Google is needed again (unix seconds). */
  sessionExpiresAt: number
}

/** A ticket this close to expiring is renewed before it is used. */
const RENEW_BEFORE_SECONDS = 5 * 60
const SESSION_URL = `${CURRENT_BACKEND_URL}/sync/member/session`

/**
 * The ticket lives in this page's memory only; the backend keeps the
 * sign-in in an HttpOnly cookie (never readable here, never in local
 * storage) that mints a new one on every visit.
 */
let current: WebSession | null = null

/**
 * The session call, none on the demo: it has no account, and the hub's
 * sign-in cookie is the visitor's own web app's, never the demo's.
 */
async function sessionCall(
  path: string,
  method: string,
  headers: HeadersInit = {},
): Promise<WebSession | null> {
  if (isDemoPage()) return null
  const response = await fetch(`${SESSION_URL}${path}`, {
    method,
    headers,
    credentials: 'include',
  })
  if (response.status === 401) return null
  const answer = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(answer.code ?? `status_${response.status}`)
  return answer as WebSession
}

/** After Google: keeps this browser signed in with the sign-in's ticket. */
export async function keepWebSignIn(ticket: string): Promise<WebSession> {
  current = await sessionCall('', 'POST', { Authorization: `Bearer ${ticket}` })
  if (!current) throw new Error('owner_unauthorized')
  return current
}

/** A later visit: the kept sign-in, with a fresh ticket; null when there is none. */
export async function resumeWebSignIn(): Promise<WebSession | null> {
  current = await sessionCall('/refresh', 'POST')
  return current
}

/** Signs this browser out of the web app (and of the admin panel on the same host). */
export async function endWebSignIn(): Promise<void> {
  current = null
  rememberSuperAdmin(false)
  await sessionCall('', 'DELETE')
}

/** The member routes' ticket, renewed first when it is about to expire. */
export async function memberTicket(): Promise<string> {
  const now = Date.now() / 1000
  if (!current || current.expiresAt - now < RENEW_BEFORE_SECONDS) {
    await resumeWebSignIn()
  }
  if (!current) throw new Error('no_session')
  return current.ticket
}
