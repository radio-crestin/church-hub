import { getChurchBinding } from './churchBinding'
import { goToChurch } from './goToChurch'
import { prefetchChurchApp } from './prefetchChurchApp'
import { fetchMemberChurches, type MemberChurch } from './webSignIn'

/**
 * The church a sign-in opens by itself: the one it was started from (its
 * page's slug) when the account is one of its users; else, on a browser
 * with no church yet, the account's only church (never a super admin's,
 * who chooses among them all).
 */
function churchToOpen(
  churches: MemberChurch[],
  superAdmin: boolean,
  slug: string | null,
): MemberChurch | null {
  const own = churches.filter((church) => church.access === 'member')
  const asked = slug ? own.find((church) => church.slug === slug) : undefined
  if (asked) return asked
  if (superAdmin || getChurchBinding() || own.length !== 1) return null
  return own[0]
}

/**
 * Right after a sign-in: opens the church it should open by itself, on
 * `rest` when given (true, the browser goes there), or nothing (false: the
 * church menu offers them all).
 */
export async function openSignedInChurch(
  slug: string | null,
  rest?: string,
): Promise<boolean> {
  const page = await fetchMemberChurches()
  // A church opens next, or a guest's app: its start gets ready meanwhile.
  prefetchChurchApp()
  const church = churchToOpen(page.churches, page.superAdmin, slug)
  if (!church) return false
  await goToChurch(church, rest)
  return true
}
