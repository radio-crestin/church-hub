import { CHAT_KEY_PARAM } from '@church-hub/chat-crypto'

import type { AccessLink } from './types'
import { getServerPort } from '../../utils/serverPort'
import { chatKeyParam } from '../chat-keys'
import { defaultNetworkAddress } from '../network/defaultNetworkAddress'
import { buildJoinUrl } from '../sync/cloud/buildJoinUrl'
import { churchAddress } from '../sync/cloud/churchAddress'
import type { CloudIdentity } from '../sync/cloud/cloudIdentityStore'

/**
 * The address an access link opens, built afresh each time so a copy made
 * later follows this PC: a cloud link is the web app's join link (it needs
 * the church's cloud identity), at the church's address, named or not: the
 * long link would tell its holder the church's secret path, so there is no
 * link (null) until this PC has the address from the cloud. A network link
 * is this PC's sign-in page on its default network address, the token in the
 * fragment, which no browser sends: it crosses the network inside the direct
 * link only. Both carry the chat keys there too, when the link's user may
 * chat.
 */
export function accessLinkUrl(
  link: AccessLink,
  identity: CloudIdentity | null,
): string | null {
  if (link.kind === 'cloud') {
    const slug = churchAddress(identity)
    return identity && slug
      ? buildJoinUrl({
          readUrl: identity.readUrl,
          token: link.token,
          serviceUrl: identity.serviceUrl,
          slug,
          churchId: identity.churchId,
          userId: link.userId,
        })
      : null
  }
  const address = defaultNetworkAddress() ?? 'localhost'
  const fragment = new URLSearchParams({ t: link.token })
  const chatKeys = chatKeyParam(identity?.churchId ?? null, link.userId)
  if (chatKeys) fragment.set(CHAT_KEY_PARAM, chatKeys)
  return `http://${address}:${getServerPort()}/open-link#${fragment}`
}
