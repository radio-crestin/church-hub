import { readAccessLinks } from './accessLinkStore'
import { ACCESS_LINK_PREFIX } from './constants'
import { hashAccessToken } from './hashAccessToken'

/** The user a network access link's token signs in as; null: not one. */
export function accessLinkUserId(token: string): number | null {
  if (!token.startsWith(ACCESS_LINK_PREFIX)) return null
  const hash = hashAccessToken(token)
  const link = readAccessLinks().find(
    (one) => one.kind === 'network' && one.tokenHash === hash,
  )
  return link?.userId ?? null
}
