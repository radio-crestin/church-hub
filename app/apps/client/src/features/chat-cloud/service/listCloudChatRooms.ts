import type { ChatMessage, ChatRoom } from '~/features/chat/types'
import { chatDeviceId } from '~/features/chat/utils/chatDeviceId'
import { readCachedChatRooms } from './cachedChatRooms'
import { readCloudChat } from './cloudChatStore'
import { listCloudChatMessages } from './listCloudChatMessages'

/** The first room of a PC that names none yet ("General", made with the chat). */
const FIRST_ROOM = { id: 1, name: 'General' }

/** `<room>:<message>,…` as a map. */
const parseMarks = (marks: string) =>
  new Map(
    marks
      .split(',')
      .filter(Boolean)
      .map((pair) => pair.split(':').map(Number) as [number, number]),
  )

/**
 * The rooms with the PC off: those it listed last, and any its own
 * messages in the log name (by their newest name), with their newest message and
 * what is unread after this device's marks.
 */
export function listCloudChatRooms(
  marks: string,
  userUuid: string | null,
): ChatRoom[] {
  const { target, entries } = readCloudChat()
  if (!target) return []
  const names = new Map(
    readCachedChatRooms(target.churchId).map((room) => [room.id, room.name]),
  )
  // Only the PC names (and makes) rooms: a member's message names none.
  for (const entry of entries)
    if (entry.byPc && entry.roomName) names.set(entry.room, entry.roomName)
  if (names.size === 0) names.set(FIRST_ROOM.id, FIRST_ROOM.name)
  const read = parseMarks(marks)
  const device = chatDeviceId()
  // As the PC counts them (service/chat/listChatRooms): a person's message
  // from another of their devices isn't own; one that names no device is.
  const isOwn = (message: ChatMessage) =>
    message.pending === true ||
    (userUuid !== null &&
      !message.guest &&
      message.senderUuid === userUuid &&
      (message.senderDevice ?? device) === device)
  return [...names]
    .sort(([a], [b]) => a - b)
    .map(([id, name]) => {
      const messages = listCloudChatMessages(id)
      const last = messages.at(-1)
      const mark = read.get(id) ?? 0
      return {
        id,
        name,
        createdAt: messages[0]?.createdAt ?? 0,
        last: last
          ? {
              id: last.id,
              senderId: last.senderId,
              senderName: last.senderName,
              guest: last.guest,
              text: last.text,
              createdAt: last.createdAt,
              proposalId: null,
              own: isOwn(last),
            }
          : null,
        unread: messages.filter(
          (message) => message.id > mark && !isOwn(message),
        ).length,
      }
    })
}
