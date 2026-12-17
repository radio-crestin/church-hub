import { isChurchHubBackend } from '~/features/app-links/service/isChurchHubBackend'
import { keepChatKeysOfJoin } from '~/features/chat-keys/service/keepChatKeysOfJoin'
import { bindingOfJoinLink } from './bindingOfJoinLink'
import {
  activateChurch,
  type ChurchBinding,
  listChurchBindings,
  saveChurchBinding,
} from './churchBinding'
import type { JoinLink, ShortJoinLink } from './parseJoinLink'

/**
 * Binds this browser or phone to the church in the link, and opens it
 * from now on: the service checks the token and answers with the church's
 * read path, whose device it is, the church's name and address and where
 * its PC answers, and all are kept (beside the browser's other churches),
 * with the chat keys the link brought: only now that its token was accepted.
 * A church kept here already never moves to a service other than Church
 * Hub's own: a forged link would carry this device off to it.
 */
export async function joinChurch(
  link: JoinLink | ShortJoinLink,
): Promise<ChurchBinding> {
  const binding = {
    ...(await bindingOfJoinLink(link)),
    verifiedAt: Date.now(),
  }
  const kept = listChurchBindings().find(
    (one) => one.churchId === binding.churchId,
  )
  if (
    kept &&
    kept.serviceUrl !== binding.serviceUrl &&
    !isChurchHubBackend(binding.serviceUrl)
  ) {
    throw new Error('This church is kept on another service')
  }
  saveChurchBinding(binding)
  await keepChatKeysOfJoin(binding.churchId, binding.serviceUrl)
  activateChurch(binding.churchId)
  return binding
}
