import type { ChurchState, ScreenLinkRecord } from '../sync/state/ChurchState'
import { screenLinkTokenHash } from './screenLinkTokenHash'

/** The standing screen link a token opens, or null (unknown, revoked, expired). */
export async function findScreenLink(
  state: ChurchState,
  token: string
): Promise<ScreenLinkRecord | null> {
  const hash = await screenLinkTokenHash(token)
  const now = Date.now()
  return (
    state.screenLinks?.find((link) => link.tokenHash === hash && link.expiresAt > now) ?? null
  )
}
