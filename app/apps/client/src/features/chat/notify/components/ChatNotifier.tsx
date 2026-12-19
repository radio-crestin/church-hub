import { useCanUseChat } from '../../hooks/useCanUseChat'
import { useChatNotifications } from '../hooks/useChatNotifications'

/** Tells of new messages wherever the app is (mounted once, in its layout). */
export function ChatNotifier() {
  return useCanUseChat() ? <Notifications /> : null
}

function Notifications() {
  useChatNotifications()
  return null
}
