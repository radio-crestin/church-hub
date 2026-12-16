import { upsertPendingChatClears } from './chatCloudState'
import { wakeChatCloudBridge } from './wakeChatCloudBridge'

/**
 * A room cleared (or deleted) here: the cloud log gets a clear for it, so
 * phones drop what came before. Only once the bridge has been linked to a
 * church (before, there is nothing there to clear).
 */
export function queueChatRoomClear(room: number): void {
  upsertPendingChatClears((clears) => [
    ...clears,
    { room, sentAt: Date.now(), messageId: crypto.randomUUID() },
  ])
  wakeChatCloudBridge()
}
