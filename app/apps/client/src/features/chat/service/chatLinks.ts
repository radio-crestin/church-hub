import { chatRequest } from './chatRequest'
import type { ChatLink } from '../types'

/** Where others reach the church computer, as for screen links. */
export interface ChatLinkEndpoints {
  internet: { publicAppUrl: string; relay: string; room: string } | null
  network: { addresses: string[]; port: number }
}

/** A link just made: its token, shown once, and where it is opened. */
export type MadeChatLink = ChatLink & {
  token: string
  endpoints: ChatLinkEndpoints
}

export const fetchChatLinks = (roomId: number) =>
  chatRequest<ChatLink[]>('GET', `/api/chat/rooms/${roomId}/links`, 200)

export const createChatLink = (roomId: number) =>
  chatRequest<MadeChatLink>('POST', `/api/chat/rooms/${roomId}/links`, 201)

export const revokeChatLink = (linkId: string) =>
  chatRequest('DELETE', `/api/chat/links/${linkId}`, 200)
