import { isChatMember } from '../chat-keys/isChatMember'
import { getAllUsers, getUserUuid } from '../users'

/** A chat member as a device shows them with the PC off. */
export interface ChatMember {
  /** Their cloud user id: the uuid their devices write to the log as. */
  uuid: string
  name: string
}

/**
 * The users who may chat (isChatMember), by the id their devices write to
 * the cloud log as: a device keeps the list, so with the PC off it shows
 * each message under its sender's name here, never one the sender typed.
 */
export function listChatMembers(): ChatMember[] {
  return getAllUsers()
    .filter(isChatMember)
    .flatMap((user) => {
      const uuid = getUserUuid(user.id)
      return uuid ? [{ uuid, name: user.name }] : []
    })
}
