import { CHAT_KEY_PARAM } from '@church-hub/chat-crypto'

import { getPublicAppUrl } from './getPublicAppUrl'
import { serviceParam } from './serviceParam'
import { chatKeyParam } from '../../chat-keys'
import { getRemoteAccessSettings } from '../../remote-access/remoteAccessSettings'
import { getSignalingBaseUrl } from '../../signaling/signalingBaseUrl'

/**
 * The link (and QR code) a phone opens to join this church server (T-168).
 * Everything after `#` sits in the fragment, so no server ever logs it.
 *
 * With the church's address (`slug`, from the service): the short link,
 * `<public app>/<slug>/join#t=<deviceToken>`, plus `&s=<sync service>`
 * off the hub's. The phone finds the church, its read path and the PC's
 * room by the address and the token (GET …/by-slug/:slug/device).
 *
 * Without one (an older service): the long link,
 * `<public app>/join#c=<churchId>-<pathSecret>&t=<deviceToken>&p=<pcSignalId>`,
 * `r` the PC room's relay when it isn't the sync service, `s` the sync
 * service always: the public app reads a long link without it (a released
 * version's) as the legacy backend's.
 *
 * Both carry `ck`, the church's chat keys (chatKeyParam), when `userId`
 * may chat: the link is a personal one, for that user's device.
 */
export function buildJoinUrl(input: {
  readUrl: string
  token: string
  serviceUrl: string
  slug: string | null
  churchId: string
  userId: number
}): string {
  const chatKeys = chatKeyParam(input.churchId, input.userId)
  if (input.slug) {
    const fragment = new URLSearchParams({
      t: input.token,
      ...serviceParam(input.serviceUrl),
    })
    if (chatKeys) fragment.set(CHAT_KEY_PARAM, chatKeys)
    return `${getPublicAppUrl()}/${input.slug}/join#${fragment}`
  }
  // The read URL ends in the church's prefix, `churches/<churchId>-<pathSecret>`.
  const church = input.readUrl.replace(/\/+$/, '').split('/').pop() ?? ''
  const params = new URLSearchParams({ c: church, t: input.token })
  const remoteAccess = getRemoteAccessSettings()
  if (remoteAccess.enabled) {
    params.set('p', remoteAccess.secret)
    const relay = getSignalingBaseUrl()
    if (relay !== input.serviceUrl) params.set('r', relay)
  }
  params.set('s', input.serviceUrl)
  if (chatKeys) params.set(CHAT_KEY_PARAM, chatKeys)
  return `${getPublicAppUrl()}/join#${params}`
}
