import type { CloudChatOutboxItem } from '../types'

const keyOf = (churchId: string) => `church-hub:chat-outbox:${churchId}`

/** The messages written with the PC off and not in the log yet, oldest first. */
export function readChatOutbox(churchId: string): CloudChatOutboxItem[] {
  const stored = localStorage.getItem(keyOf(churchId))
  return stored ? (JSON.parse(stored) as CloudChatOutboxItem[]) : []
}

/** Changes the outbox (read and written at once). */
export function upsertChatOutbox(
  churchId: string,
  change: (items: CloudChatOutboxItem[]) => CloudChatOutboxItem[],
): void {
  const items = change(readChatOutbox(churchId))
  if (items.length === 0) localStorage.removeItem(keyOf(churchId))
  else localStorage.setItem(keyOf(churchId), JSON.stringify(items))
}
