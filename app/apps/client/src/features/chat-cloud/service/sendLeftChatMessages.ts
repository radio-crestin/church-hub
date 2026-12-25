import { readDeviceChatKeys } from '~/features/chat-keys'
import { createLogger } from '~/utils/logger'
import { readChatOutbox } from './chatOutbox'
import { churchChatTarget } from './readCloudChatTarget'
import { sendChatOutbox } from './sendChatOutbox'

const logger = createLogger('chat-cloud')
const FIRST_RETRY_MS = 2_000
const MAX_RETRY_MS = 60_000

/**
 * Sends the messages a phone wrote with the PC off and no internet, the app
 * back on the PC before they went: the PC adds them to its chat from the
 * log, as it does any device's. Tried until they are there, or `signal`.
 * Only once this device's keys are the PC's (useChatKeysOfPc): sealed with
 * an older one, someone removed since could read them.
 */
export async function sendLeftChatMessages(signal: AbortSignal): Promise<void> {
  const target = churchChatTarget()
  if (!target) return
  let retry = FIRST_RETRY_MS
  while (!signal.aborted && readChatOutbox(target.churchId).length > 0) {
    try {
      const ring = await readDeviceChatKeys(target.churchId)
      if (!ring || (await sendChatOutbox(target, ring))) return
    } catch (error) {
      logger.warn('Messages written with the PC off are not sent yet', error)
    }
    await new Promise((resolve) => setTimeout(resolve, retry))
    retry = Math.min(retry * 2, MAX_RETRY_MS)
  }
}
