import { toChatMessage } from '../../service/sendChatMessage'
import type { ChatMessage, ChatMessagePage } from '../../types'

/** Where a guest's requests go, signed in with the link's token. */
export interface GuestChatServer {
  /** The computer's address: its own page's, or the tunnel's. */
  api: string
  token: string
}

/** The link no longer stands (revoked, expired): the page says so. */
export class GuestLinkRefused extends Error {
  constructor() {
    super('The chat link was refused')
  }
}

async function guestRequest<T>(
  { api, token }: GuestChatServer,
  path: string,
  init: RequestInit = {},
): Promise<{ status: number; body: T }> {
  const response = await fetch(`${api}/api/chat/guest/${path}`, {
    ...init,
    headers: {
      ...init.headers,
      'Content-Type': 'application/json',
      'X-User-Auth': token,
    },
  })
  if (response.status === 401) throw new GuestLinkRefused()
  return { status: response.status, body: (await response.json()) as T }
}

/** The room the link opens: its name. */
export async function fetchGuestRoom(server: GuestChatServer) {
  const { status, body } = await guestRequest<{
    data?: { room: { id: number; name: string }; expiresAt: number }
  }>(server, 'room')
  if (status !== 200 || !body.data) {
    throw new Error(`Guest room not loaded (HTTP ${status})`)
  }
  return body.data
}

/** The room's messages after `afterId` (all when 0). */
export async function fetchGuestMessages(
  server: GuestChatServer,
  afterId: number,
): Promise<ChatMessagePage> {
  const { status, body } = await guestRequest<ChatMessagePage>(
    server,
    `messages?after=${afterId}`,
  )
  if (status !== 200)
    throw new Error(`Guest messages not loaded (HTTP ${status})`)
  return body
}

/** Writes under the guest's name; a ChatSendError says why not. */
export async function sendGuestMessage(
  server: GuestChatServer,
  name: string,
  text: string,
): Promise<ChatMessage> {
  const { status, body } = await guestRequest<{ data?: ChatMessage }>(
    server,
    'messages',
    { method: 'POST', body: JSON.stringify({ name, text }) },
  )
  return toChatMessage(status, body)
}
