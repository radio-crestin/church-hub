/**
 * Sidebar pages whose title has counted unread messages this session
 * (WhatsApp's "(3) WhatsApp"): their webview keeps running hidden, or
 * their sidebar badge would stop following new messages.
 */
const countingPages = new Set<string>()

export function markUnreadCountingPage(pageId: string): void {
  countingPages.add(pageId)
}

export function isUnreadCountingPage(pageId: string): boolean {
  return countingPages.has(pageId)
}
