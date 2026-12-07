import {
  activateChurch,
  type ChurchBinding,
  saveChurchBinding,
} from './churchBinding'
import { fetchDevice } from './fetchDevice'
import { fetchReadUrl } from './fetchReadUrl'
import type { JoinLink } from './parseJoinLink'

/**
 * Binds this browser or phone to the church in the link, and opens it
 * from now on: the service checks the token and answers with the church's
 * read path, whose device it is and the church's name and address, and all
 * are kept (beside the browser's other churches).
 */
export async function joinChurch(link: JoinLink): Promise<ChurchBinding> {
  const [readUrl, device] = await Promise.all([
    fetchReadUrl(link),
    fetchDevice(link),
  ])
  const binding = { ...link, readUrl, ...device, verifiedAt: Date.now() }
  saveChurchBinding(binding)
  activateChurch(binding.churchId)
  return binding
}
