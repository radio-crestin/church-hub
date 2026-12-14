import { useChatUnreadCount } from './useChatUnreadCount'

/** The sidebar badge's text: "3", "99+", or nothing when all is read. */
export function useChatUnreadBadge(): string | undefined {
  const count = useChatUnreadCount()
  if (count === 0) return undefined
  return count > 99 ? '99+' : String(count)
}
