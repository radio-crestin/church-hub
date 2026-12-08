import {
  forgetAccountChurches,
  rememberAccountChurches,
} from './accountChurches'
import { appHomeOf } from './appHome'
import { bindOpenedDevice, type OpenedDevice } from './bindOpenedDevice'
import { activateChurch, saveChurchBinding } from './churchBinding'
import { CURRENT_BACKEND_URL } from './currentBackendUrl'
import { memberRequest } from './memberRequest'
import { prefetchChurchApp } from './prefetchChurchApp'
import { markStep } from '../utils/markStep'

const BASE = import.meta.env.BASE_URL
const PENDING_KEY = 'church-hub-web-sign-in'
/** The web sign-in's own page: where Google sends the browser back. */
export const LOGIN_PATH = `${BASE}login`

/** The sign-in, asked for from a church's page: that church opens when the account is its user. */
export const loginPathFor = (slug: string) =>
  `${LOGIN_PATH}?${new URLSearchParams({ church: slug })}`

/** The sign-in, asked for to start or join one more church (the app's church switcher). */
export const ADD_CHURCH_PATH = `${LOGIN_PATH}?add=1`

/** Asked for to start or join one more church (ADD_CHURCH_PATH). */
export const addingChurch = () =>
  new URLSearchParams(window.location.search).has('add')

/** The church page the sign-in was asked for from (loginPathFor), if any. */
export const churchAskedFor = () =>
  new URLSearchParams(window.location.search).get('church')

/** A church the signed-in account may open, and as whom. */
export interface MemberChurch {
  churchId: string
  name: string
  slug: string | null
  city: string | null
  /** ISO 3166-1 alpha-2. */
  country: string | null
  /** member: one of its users (or its owner); admin: a Church Hub super admin. */
  access: 'member' | 'admin'
  /** The user it opens as; null: no active super admin to open it as. */
  userName: string | null
  userCount: number
  deviceCount: number
}

/** The churches the signed-in account may open: for a super admin, every church, a page at a time. */
export interface MemberChurchesPage {
  email: string
  superAdmin: boolean
  /** For a super admin, the admin panel online; null when it isn't served publicly. */
  adminPanelUrl: string | null
  churches: MemberChurch[]
  nextCursor: string | null
}

export type SignInReturn =
  | {
      kind: 'signedIn'
      /**
       * What the member routes are called with: a Church Hub super admin's
       * admin ticket when the backend gave one (it opens every church),
       * else the account's own ticket.
       */
      ticket: string
      slug: string | null
    }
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
  const ticket = params.get('adminTicket') ?? params.get('ticket')
  if (!ticket) return { kind: 'failed', error: params.get('error') ?? 'failed' }
  return { kind: 'signedIn', ticket, slug: pending.slug }
}

/**
 * The churches where the signed-in account is a user (or the owner); for a
 * Church Hub super admin, then every other church, searched by `query`,
 * continued from `cursor`.
 */
export async function fetchMemberChurches(
  page: { query?: string; cursor?: string | null } = {},
): Promise<MemberChurchesPage> {
  const params = new URLSearchParams()
  if (page.query) params.set('query', page.query)
  if (page.cursor) params.set('cursor', page.cursor)
  const search = params.toString()
  markStep('churches-requested')
  const listed = await memberRequest<MemberChurchesPage>(
    `/churches${search ? `?${search}` : ''}`,
  ).catch((error: Error) => {
    if (error.message === 'no_session') forgetAccountChurches()
    throw error
  })
  markStep('churches-listed')
  // The whole list (unsearched, first page): the sidebar's switcher reads it.
  if (!search) rememberAccountChurches(listed.churches.map((c) => c.churchId))
  // One of them is likely opened next: its start gets ready meanwhile.
  if (listed.churches.length > 0) prefetchChurchApp()
  return listed
}

/**
 * Opens a church in this browser as the account's user (a super admin who
 * is none: as the church's super admin, audited): a device of its own,
 * bound from the backend's answer, then the app.
 */
export async function openMemberChurch({
  churchId,
  name,
  slug,
}: Pick<MemberChurch, 'churchId' | 'name' | 'slug'>): Promise<void> {
  markStep('device-requested')
  const device = await memberRequest<OpenedDevice>(
    `/churches/${encodeURIComponent(churchId)}/devices`,
    'POST',
  )
  markStep('device-created')
  const binding = {
    ...(await bindOpenedDevice(device)),
    churchName: name,
    slug,
  }
  saveChurchBinding(binding)
  activateChurch(binding.churchId)
  markStep('joined')
  window.location.replace(appHomeOf(binding))
}
