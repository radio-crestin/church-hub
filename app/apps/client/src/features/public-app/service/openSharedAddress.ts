import { createLogger } from '~/utils/logger'
import { requestChurchMenu } from './churchMenuRequest'
import { churchMatchOf, type PublicChurch } from './churchPage'
import { goToChurch } from './goToChurch'
import { resumeWebSignIn } from './webSession'
import { fetchMemberChurches, type MemberChurch } from './webSignIn'

const logger = createLogger('public-app')
const BASE = import.meta.env.BASE_URL

export type SharedAddressOutcome =
  /** The account's church opens there (the browser goes). */
  | { kind: 'opening' }
  /** The app starts, its church menu asking to sign in (or saying it failed). */
  | { kind: 'signIn' }
  /** Signed in as an account that is no user of the church. */
  | { kind: 'noAccess'; email: string }

/** The account's church that is `church` (matched by its id's hash, so an old slug works too). */
async function ownChurchOf(
  churches: MemberChurch[],
  church: PublicChurch,
): Promise<MemberChurch | null> {
  for (const own of churches) {
    if (own.access !== 'member') continue
    if ((await churchMatchOf(own.churchId)) === church.churchMatch) return own
  }
  return null
}

/** The app starts at its home, its church menu open with `request`'s words. */
function startWithMenu(request: Parameters<typeof requestChurchMenu>[0]) {
  requestChurchMenu(request)
  window.history.replaceState(null, '', `${BASE}present`)
  return { kind: 'signIn' } as const
}

/**
 * A page of a church this browser doesn't keep, opened from its address
 * (`/<slug>/songs/12`, a link someone shared): the address picks the
 * church, the account decides. Its user: the church opens on that page (a
 * device of the account's user, made now). Signed out: the app asks to
 * sign in first, and comes back to the page. Anyone else: no access, and
 * nothing of the church loads (the backend gives its devices to its users
 * only).
 */
export async function openSharedAddress(
  church: PublicChurch,
  rest: string,
): Promise<SharedAddressOutcome> {
  try {
    if (!(await resumeWebSignIn())) {
      return startWithMenu({
        kind: 'signInFor',
        church: church.name,
        target: { slug: church.slug, rest },
      })
    }
    const page = await fetchMemberChurches()
    const own = await ownChurchOf(page.churches, church)
    if (!own) return { kind: 'noAccess', email: page.email }
    await goToChurch(own, rest)
    return { kind: 'opening' }
  } catch (error) {
    logger.warn('Opening a church from its address failed', error)
    return startWithMenu({ kind: 'failed' })
  }
}
