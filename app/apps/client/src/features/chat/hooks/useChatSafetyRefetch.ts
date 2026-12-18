import { useCloudChatStatus } from '~/features/chat-cloud'
import { useSocketConnected } from '~/features/presentation/socket/socketStore'

/** While nothing pushes a change: the socket is down or the chat is in the cloud. */
const SAFETY_REFETCH_MS = 30_000

/**
 * How often the chat's queries are asked again. With the PC's socket open
 * every change is pushed (`chat_changed`), and a gap in it reads them again
 * (refreshAfterSocketGap), so nothing is asked; with it down, or chatting
 * through the cloud log, which pushes nothing, every 30 s.
 */
export function useChatSafetyRefetch(): number | false {
  const socketConnected = useSocketConnected()
  const cloud = useCloudChatStatus() === 'on'
  return socketConnected && !cloud ? false : SAFETY_REFETCH_MS
}
