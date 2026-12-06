/**
 * The unread count a page puts at the start of its title, as WhatsApp's
 * "(3) WhatsApp" or "(99+) WhatsApp": "3", "99+". Null when it has none.
 */
export function unreadCountFromTitle(title: string): string | null {
  const count = title.match(/^\s*\((\d+\+?)\)/)?.[1]
  if (!count || Number.parseInt(count, 10) === 0) return null
  return count
}
