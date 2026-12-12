import { accessLinkUrl } from './accessLinkUrl'
import type { AccessLink, AccessLinkInfo } from './types'
import type { CloudIdentity } from '../sync/cloud/cloudIdentityStore'

/** A link as listed; null when it can't be opened (a cloud one, offline from the cloud). */
export function describeAccessLink(
  link: AccessLink,
  userName: string,
  identity: CloudIdentity | null,
  lastSeenAt: number | null = null,
): AccessLinkInfo | null {
  const url = accessLinkUrl(link, identity)
  if (!url) return null
  return {
    id: link.id,
    kind: link.kind,
    userId: link.userId,
    userName,
    name: link.name,
    createdAt: link.createdAt,
    url,
    lastSeenAt,
  }
}
