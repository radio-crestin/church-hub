import type { AccessLink } from './types'
import { getServerPort } from '../../utils/serverPort'
import { getExternalInterfaces } from '../network/getExternalInterfaces'
import { buildJoinUrl } from '../sync/cloud/buildJoinUrl'
import type { CloudIdentity } from '../sync/cloud/cloudIdentityStore'

/**
 * The address an access link opens, built afresh each time so a copy made
 * later follows this PC: a cloud link is the web app's join link (it needs
 * the church's cloud identity); a network link is this PC's sign-in page
 * on its first network address.
 */
export function accessLinkUrl(
  link: AccessLink,
  identity: CloudIdentity | null,
): string | null {
  if (link.kind === 'cloud') {
    return identity
      ? buildJoinUrl({
          readUrl: identity.readUrl,
          token: link.token,
          serviceUrl: identity.serviceUrl,
          slug: identity.churchSlug ?? null,
        })
      : null
  }
  const address = getExternalInterfaces()[0]?.address ?? 'localhost'
  return `http://${address}:${getServerPort()}/api/auth/user/${encodeURIComponent(link.token)}`
}
