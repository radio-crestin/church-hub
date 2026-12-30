import { readAccessLinks } from './accessLinkStore'
import { ACCESS_LINK_PREFIX } from './constants'
import { hashAccessToken } from './hashAccessToken'
import type { AccessLink } from './types'

/** The network access link a token is of; null: not one. */
export function accessLinkOf(token: string): AccessLink | null {
  if (!token.startsWith(ACCESS_LINK_PREFIX)) return null
  const hash = hashAccessToken(token)
  const link = readAccessLinks().find(
    (one) => one.kind === 'network' && one.tokenHash === hash,
  )
  return link ?? null
}
