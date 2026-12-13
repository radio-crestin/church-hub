import type { ChurchBinding } from './churchBinding'
import { fetchDevice } from './fetchDevice'
import { fetchDeviceByAddress } from './fetchDeviceByAddress'
import { fetchReadUrl } from './fetchReadUrl'
import {
  isShortJoinLink,
  type JoinLink,
  type ShortJoinLink,
} from './parseJoinLink'

/**
 * What the service says of the church in the link: by its id and the PC's
 * room in a long link, by its address alone in a short one.
 */
export async function bindingOfJoinLink(
  link: JoinLink | ShortJoinLink,
): Promise<Omit<ChurchBinding, 'verifiedAt'>> {
  if (isShortJoinLink(link)) {
    const found = await fetchDeviceByAddress(link)
    return {
      pcSignalId: null,
      relayUrl: link.serviceUrl,
      ...found,
      serviceUrl: link.serviceUrl,
      token: link.token,
    }
  }
  const [readUrl, device] = await Promise.all([
    fetchReadUrl(link),
    fetchDevice(link),
  ])
  return { ...link, readUrl, ...device }
}
