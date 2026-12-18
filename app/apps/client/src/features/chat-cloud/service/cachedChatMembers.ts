import type { CloudChatMember } from '../types'

const keyOf = (churchId: string) => `church-hub:chat-members:${churchId}`

/** Who may chat, as the PC last listed them: each one's name by cloud user id. */
export function readCachedChatMembers(churchId: string): Map<string, string> {
  const stored = localStorage.getItem(keyOf(churchId))
  const members = stored ? (JSON.parse(stored) as CloudChatMember[]) : []
  return new Map(members.map(({ uuid, name }) => [uuid, name]))
}

/** Keeps the PC's list of who may chat, so their names show with it off. */
export function upsertCachedChatMembers(
  churchId: string,
  members: CloudChatMember[],
): void {
  localStorage.setItem(
    keyOf(churchId),
    JSON.stringify(members.map(({ uuid, name }) => ({ uuid, name }))),
  )
}
