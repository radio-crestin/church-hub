import { type APIRequestContext, expect } from '@playwright/test'

import { rawRequest } from './raw-request'

/** A chat message as the API answers it. */
export interface ChatMessage {
  id: number
  roomId: number
  senderId: number | null
  senderName: string
  guest: boolean
  text: string
  createdAt: number
}

export interface ChatRoom {
  id: number
  name: string
}

/** A request to the test server signed in with `token` (`X-User-Auth`). */
export function chatCall(
  base: string,
  token: string,
  method: string,
  path: string,
  body?: unknown,
) {
  return rawRequest(base, path, {
    method,
    headers: {
      'X-User-Auth': token,
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

/** A room of the spec's own, made by the super admin (`request`). */
export async function addRoom(
  request: APIRequestContext,
  name: string,
): Promise<ChatRoom> {
  const made = await request.post('/api/chat/rooms', { data: { name } })
  expect(made.status()).toBe(201)
  return (await made.json()).data
}

/** Deletes the rooms a spec made; the rooms other specs write in stay. */
export async function deleteRooms(
  request: APIRequestContext,
  rooms: ChatRoom[],
) {
  for (const room of rooms) await request.delete(`/api/chat/rooms/${room.id}`)
}

/** A room's messages after `after`, as `token`'s user reads them. */
export async function listMessages(
  base: string,
  token: string,
  roomId: number,
  after?: number,
) {
  const query = after === undefined ? '' : `?after=${after}`
  const res = await chatCall(
    base,
    token,
    'GET',
    `/api/chat/rooms/${roomId}/messages${query}`,
  )
  expect(res.status).toBe(200)
  return JSON.parse(res.body) as {
    data: ChatMessage[]
    oldestId: number | null
  }
}

/** Sends `text` to a room as `token`'s user. */
export function sendMessage(
  base: string,
  token: string,
  roomId: number,
  text: unknown,
) {
  return chatCall(base, token, 'POST', `/api/chat/rooms/${roomId}/messages`, {
    text,
  })
}

/** A new user with just `permissions`, deleted with `created`. */
export async function addChatUser(
  request: APIRequestContext,
  permissions: string[],
  created: number[],
) {
  const name = `E2E Chat ${permissions.join(' ')} ${Date.now()}`
  const res = await request.post('/api/users', {
    data: { name, permissions },
  })
  expect(res.ok()).toBe(true)
  const { data } = await res.json()
  created.push(data.user.id)
  return { id: data.user.id as number, name, token: data.token as string }
}
