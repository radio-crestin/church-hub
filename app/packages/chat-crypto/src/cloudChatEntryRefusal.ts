import type { CloudChatPayload } from './types'

/**
 * Why an opened entry can't be taken from who the log says wrote it
 * (`userId`: a device's user; null: a PC), or null when it can. The key is
 * the whole church's, so the payload alone doesn't prove who wrote it: a
 * member's device must name itself as the log names it, and only the PC
 * clears a room.
 */
export function cloudChatEntryRefusal(
  payload: CloudChatPayload,
  userId: string | null,
): string | null {
  if (userId === null) return null
  if (payload.kind === 'clear') return 'only the PC clears a room'
  if (payload.sender !== userId) return 'its sender isn’t who wrote it'
  return null
}
