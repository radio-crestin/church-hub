import { getStoredUserToken } from '~/service/api-url'
import { createLogger } from '~/utils/logger'
import { chatKeysRequest } from './chatKeysRequest'
import { keepChatKeysOfSignIn } from './keepChatKeysOfSignIn'
import { provesChatKeys } from './provesChatKeys'
import { readDeviceChatKeys } from './readDeviceChatKeys'
import { takePcChatKeys } from './takePcChatKeys'
import { holdUnprovenChatKeys } from './unprovenChatKeys'

const logger = createLogger('chat-keys')

/**
 * On every connection to the PC: fetches the church's chat keys and keeps
 * them (takePcChatKeys). On a device that holds the church's keys already,
 * only from a PC that proves it holds one of them (provesChatKeys); any
 * other (a reinstalled PC, or a server answering as the church's) gets
 * nothing and changes nothing until the user takes its keys
 * (ChatKeysConfirm). Returns the ids held, current last; null when the
 * server keeps no chat key, or its keys wait for the user.
 */
export async function syncChatKeys(): Promise<string[] | null> {
  const bundle = await chatKeysRequest('GET')
  if (!bundle) {
    // The server accepted this user but keeps no key: a scanned code's
    // keys may stand in, if the code brought the token it accepted.
    await keepChatKeysOfSignIn(getStoredUserToken())
    return null
  }
  const ring = await readDeviceChatKeys(bundle.churchId)
  if (ring && !(await provesChatKeys(bundle, ring))) {
    logger.warn(
      'The PC holds none of this device’s chat keys: kept none of its keys, gave none back',
    )
    holdUnprovenChatKeys(bundle)
    return null
  }
  return takePcChatKeys(bundle)
}
