import {
  buildDirectGuestChatUrl,
  buildGuestChatUrl,
} from '../guest/service/chatLinkUrl'
import type { MadeChatLink } from '../service/chatLinks'

/** One way to open a guest link, and its URL. */
export interface GuestLinkUrl {
  /** `internet`, or the computer's address on the church network. */
  way: string
  url: string
}

/** A new link's URLs: over the internet first (it works from anywhere), then each LAN address. */
export function guestLinkUrls({
  token,
  endpoints,
}: MadeChatLink): GuestLinkUrl[] {
  const { internet, network } = endpoints
  const online = internet
    ? [
        {
          way: 'internet',
          url: buildGuestChatUrl(internet.publicAppUrl, { ...internet, token }),
        },
      ]
    : []
  return [
    ...online,
    ...network.addresses.map((address) => ({
      way: address,
      url: buildDirectGuestChatUrl(`http://${address}:${network.port}`, token),
    })),
  ]
}
