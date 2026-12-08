import {
  activateChurch,
  type ChurchBinding,
  saveChurchBinding,
} from './churchBinding'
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
async function bindingOf(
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

/**
 * Binds this browser or phone to the church in the link, and opens it
 * from now on: the service checks the token and answers with the church's
 * read path, whose device it is, the church's name and address and where
 * its PC answers, and all are kept (beside the browser's other churches).
 */
export async function joinChurch(
  link: JoinLink | ShortJoinLink,
): Promise<ChurchBinding> {
  const binding = { ...(await bindingOf(link)), verifiedAt: Date.now() }
  saveChurchBinding(binding)
  activateChurch(binding.churchId)
  return binding
}
