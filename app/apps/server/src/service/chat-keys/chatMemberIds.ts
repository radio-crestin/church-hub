import { isChatMember } from './isChatMember'
import { getAllUsers } from '../users'

/** The users who may hold the chat keys now (isChatMember). */
export function chatMemberIds(): Set<number> {
  return new Set(
    getAllUsers()
      .filter(isChatMember)
      .map((user) => user.id),
  )
}
