import { type DeletionReturn, deletionReturn } from './accountDeletion'
import { appHomeOf } from './appHome'
import { bindOpenedDevice, type OpenedDevice } from './bindOpenedDevice'
import { churchAddressOf, safeRest } from './churchAddress'
import { activateChurch, saveChurchBinding } from './churchBinding'
import { CURRENT_BACKEND_URL } from './currentBackendUrl'
import { memberRequest } from './memberRequest'
import { SIGN_IN_RETURN_PATH } from './signInPaths'
import { savePendingSignIn, takePendingSignIn } from './signInPending'
import type { SignInProvider } from './signInProviders'
import { rememberSuperAdmin } from './superAdminHint'
import { markStep } from '../utils/markStep'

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
  | ({
      kind: 'signedIn'
      /**
       * What the member routes are called with: a Church Hub super admin's
       * admin ticket when the backend gave one (it opens every church),
       * else the account's own ticket.
       */
      ticket: string
    } & SignInStart)
  | ({ kind: 'failed'; error: string } & SignInStart)
  | DeletionReturn

/** What a sign-in was started for, carried through Google or Apple. */
export interface SignInStart {
  /** The church page it was started from: that church opens when the account is one of its users. */
  slug: string | null
  /** Started to join or start a church: the app opens on that. */
  add: boolean
  /** The page under the church's address it was started for (`/songs/12`): it opens there. */
  rest: string | null
}

/**
 * Sends the browser to the sign-in with Google or Apple (the backend's, the
 * one the church PC's owner uses); it comes back to SIGN_IN_RETURN_PATH
 * (finishSignIn), which carries on with what it was started for.
 */
export function startWebSignIn(
  provider: SignInProvider,
  { slug = null, add = false, rest = null }: Partial<SignInStart> = {},
): void {
  const nonce = crypto.randomUUID()
  const start: SignInStart = { slug, add, rest }
  savePendingSignIn({ nonce, ...start })
  const url = new URL(`${CURRENT_BACKEND_URL}/sync/owner/sign-in`)
  url.searchParams.set(
    'returnUrl',
    `${window.location.origin}${SIGN_IN_RETURN_PATH}`,
  )
  url.searchParams.set('nonce', nonce)
  if (provider !== 'google') url.searchParams.set('provider', provider)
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
 * with (for a deletion's confirming sign-in, whether it deleted the
 * account); null when the page wasn't opened by a sign-in. The caller
 * takes the answer (its ticket) off the address at once.
 */
export function readSignInReturn(): SignInReturn | null {
  const params = signInParams()
  if (!params.has('nonce')) return null
  const pending = takePendingSignIn()
  if (!pending || pending.nonce !== params.get('nonce')) {
    return {
      kind: 'failed',
      error: 'unknown_sign_in',
      slug: null,
      add: false,
      rest: null,
    }
  }
  if (pending.deletion) return deletionReturn(params, pending.deletion)
  const start: SignInStart = {
    slug: pending.slug,
    add: pending.add === true,
    // Checked again: it becomes an address once the church opens.
    rest: pending.rest ? safeRest(pending.rest) : null,
  }
  const ticket = params.get('adminTicket') ?? params.get('ticket')
  if (!ticket) {
    return { kind: 'failed', error: params.get('error') ?? 'failed', ...start }
  }
  return { kind: 'signedIn', ticket, ...start }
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
    if (error.message === 'no_session') rememberSuperAdmin(false)
    throw error
  })
  markStep('churches-listed')
  rememberSuperAdmin(listed.superAdmin)
  return listed
}

/**
 * Opens a church in this browser as the account's user (a super admin who
 * is none: as the church's super admin, audited): a device of its own,
 * bound from the backend's answer, then the app, on `rest` (a page under
 * the church's address, safeRest-checked) or its home.
 */
export async function openMemberChurch(
  { churchId, name, slug }: Pick<MemberChurch, 'churchId' | 'name' | 'slug'>,
  rest?: string,
): Promise<void> {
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
  window.location.replace(
    rest ? churchAddressOf(binding, rest) : appHomeOf(binding),
  )
}
