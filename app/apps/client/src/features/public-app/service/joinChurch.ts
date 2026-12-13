import { bindingOfJoinLink } from './bindingOfJoinLink'
import {
  activateChurch,
  type ChurchBinding,
  saveChurchBinding,
} from './churchBinding'
import type { JoinLink, ShortJoinLink } from './parseJoinLink'

/**
 * Binds this browser or phone to the church in the link, and opens it
 * from now on: the service checks the token and answers with the church's
 * read path, whose device it is, the church's name and address and where
 * its PC answers, and all are kept (beside the browser's other churches).
 */
export async function joinChurch(
  link: JoinLink | ShortJoinLink,
): Promise<ChurchBinding> {
  const binding = {
    ...(await bindingOfJoinLink(link)),
    verifiedAt: Date.now(),
  }
  saveChurchBinding(binding)
  activateChurch(binding.churchId)
  return binding
}
