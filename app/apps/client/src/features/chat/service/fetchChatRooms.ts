import { hasChurchPc } from '~/features/app-runtime'
import {
  keepChatMembersOfPc,
  listCloudChatRooms,
  readCloudChat,
  upsertCachedChatRooms,
  usesCloudChat,
} from '~/features/chat-cloud'
import { getChurchBinding } from '~/features/public-app/service/churchBinding'
import { chatRequest } from './chatRequest'
import type { ChatRoom } from '../types'
import { chatDeviceId } from '../utils/chatDeviceId'

/**
 * The rooms, counting what is unread after `marks` (`<room>:<message>,…`):
 * from the PC, kept for when it is off (with who may chat); with it off,
 * from the cloud log.
 */
export async function fetchChatRooms(marks: string): Promise<ChatRoom[]> {
  if (usesCloudChat()) {
    return listCloudChatRooms(marks, readCloudChat().target?.userUuid ?? null)
  }
  const query = new URLSearchParams({ device: chatDeviceId() })
  if (marks) query.set('read', marks)
  const rooms = await chatRequest<ChatRoom[]>(
    'GET',
    `/api/chat/rooms?${query}`,
    200,
  )
  const binding = getChurchBinding()
  if (binding) {
    upsertCachedChatRooms(binding.churchId, rooms)
    // Only the church PC's list: the browser's own server stands in for it.
    if (hasChurchPc()) await keepChatMembersOfPc(binding.churchId)
  }
  return rooms
}
