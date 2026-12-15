import { hasChurchPc } from '~/features/app-runtime'
import { cacheQuery } from '~/features/navigation/service/cacheQuery'
import { warmFirstScreen } from '~/features/navigation/service/warmFirstScreen'
import { chatMessagesQuery } from '../hooks/useChatMessages'

/** The chat's first screen: its messages, kept by the church computer. */
export function warmChatPage(): Promise<void> {
  if (!hasChurchPc()) return Promise.resolve()
  return warmFirstScreen([cacheQuery(chatMessagesQuery())])
}
