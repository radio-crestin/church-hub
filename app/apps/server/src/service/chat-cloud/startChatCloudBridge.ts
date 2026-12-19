import { CHAT_CLOUD_IDLE_MS, CHAT_CLOUD_MAX_BACKOFF_MS } from './constants'
import { runChatCloudRound } from './runChatCloudRound'
import { onChatCloudWake } from './wakeChatCloudBridge'
import { createLogger } from '../../utils/logger'
import { broadcastChatChanged } from '../../websocket'

const logger = createLogger('chat-cloud')

/** Sleeps `ms`, or less when woken. */
function pause(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener('abort', () => {
      clearTimeout(timer)
      resolve()
    })
  })
}

/**
 * Keeps the PC's chat and the church's encrypted cloud log the same, for
 * as long as the server runs: what is written here goes there (woken at
 * once), and what phones write there comes here, read by a long poll.
 * A church whose cloud chat is off, or a PC not linked, is checked again
 * every 5 minutes (or at the next local message).
 */
export function startChatCloudBridge(): void {
  let controller = new AbortController()
  onChatCloudWake(() => controller.abort())
  void (async () => {
    let backoff = 1_000
    for (;;) {
      controller = new AbortController()
      const { signal } = controller
      const outcome = await runChatCloudRound(signal).catch((error: Error) => {
        if (signal.aborted) return 'again' as const
        logger.warning(`Chat cloud round failed: ${error.message}`)
        return 'retry' as const
      })
      if (outcome === 'changed') broadcastChatChanged()
      if (outcome === 'retry') {
        await pause(backoff, signal)
        backoff = Math.min(backoff * 2, CHAT_CLOUD_MAX_BACKOFF_MS)
        continue
      }
      backoff = 1_000
      if (outcome === 'idle') await pause(CHAT_CLOUD_IDLE_MS, signal)
    }
  })()
}
