import { parseChatKeyFragment } from '@church-hub/chat-crypto'

import { createLogger } from '~/utils/logger'
import { canKeepChatKeys } from './canKeepChatKeys'
import { holdChatKeys } from './heldChatKeys'
import { saveChatKeys } from './saveChatKeys'
import { takeChatKeyParamOfAddress } from './takeChatKeyParamOfAddress'
import { takeLinkSignInMark } from './takeLinkSignInMark'
import { takeStashedChatKeys } from './takeStashedChatKeys'

const logger = createLogger('chat-keys')

/**
 * At start: takes the chat keys out of this page's address (and out of
 * storage, where a scan stashed them before its reload), then keeps them
 * only with proof that the link that brought them was accepted:
 * - a sign-in link its server just accepted (takeLinkSignInMark): kept now;
 * - an invite: held until it joins (keepChatKeysOfJoin);
 * - a scanned pairing code: held until the server accepts its token
 *   (keepChatKeysOfSignIn).
 * Any other page's `ck` (a link anyone could send) is dropped, and a link's
 * keys never become current on a ring the device has (saveChatKeys).
 */
export function takeChatKeysOfPage(): void {
  const ck = takeChatKeyParamOfAddress()
  const signedIn = takeLinkSignInMark()
  const stashed = takeStashedChatKeys()
  if (!canKeepChatKeys()) return
  const bundle = ck === null ? null : parseChatKeyFragment(ck)
  if (bundle && signedIn) {
    saveChatKeys(bundle, 'link').catch((error) =>
      logger.warn('Could not keep the sign-in link’s chat keys', error),
    )
  } else if (bundle) holdChatKeys({ bundle, token: null })
  else if (stashed) holdChatKeys(stashed)
}
