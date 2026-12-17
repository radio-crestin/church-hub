import { hasChurchPc } from '~/features/app-runtime'
import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import { chatMessagesQuery } from '../hooks/useChatMessages'
import { readChatRoomChoice } from '../utils/chatRoomChoice'

/**
 * The chat's first screen: the messages of the room this device last
 * opened, kept by the church computer.
 */
export function warmChatPage(): Promise<void> {
  const roomId = readChatRoomChoice()
  if (!hasChurchPc() || roomId === null) return Promise.resolve()
  return warmFirstScreen([cacheQuery(chatMessagesQuery(roomId))])
}
