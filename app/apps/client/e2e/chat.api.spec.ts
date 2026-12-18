import { expect, test } from '@playwright/test'

import {
  addChatUser,
  addRoom,
  type ChatMessage,
  type ChatRoom,
  chatCall,
  deleteRooms,
  listMessages,
  sendMessage,
} from './helpers/chat-api'

/**
 * Messages in the chat's rooms: whoever has `chat.use` reads and sends plain
 * text, 1 to 500 characters, at most 5 in 10 seconds; a room's list gives
 * what came after the last message a page has. (Who is refused:
 * route-permissions.api.spec.ts. Rooms, clearing and guests:
 * chat-rooms.api.spec.ts. The seed and the 30-day cleanup:
 * chat-seed-retention.api.spec.ts.)
 */

const createdUsers: number[] = []
const rooms: ChatRoom[] = []

test.afterAll(async ({ request }) => {
  await deleteRooms(request, rooms)
  for (const id of createdUsers) await request.delete(`/api/users/${id}`)
})

test('a message is sent with its sender, listed after the last one a page has', async ({
  request,
  baseURL,
}) => {
  const base = baseURL as string
  const room = await addRoom(request, `E2E Messages ${Date.now()}`)
  rooms.push(room)
  const singer = await addChatUser(
    request,
    ['songs.view', 'chat.use'],
    createdUsers,
  )
  expect((await listMessages(base, singer.token, room.id)).data).toEqual([])

  const sent = await sendMessage(
    base,
    singer.token,
    room.id,
    '  Can we sing verse 3 twice?  ',
  )
  expect(sent.status).toBe(201)
  const message = (JSON.parse(sent.body) as { data: ChatMessage }).data
  expect(message).toMatchObject({
    roomId: room.id,
    senderId: singer.id,
    senderName: singer.name,
    guest: false,
    text: 'Can we sing verse 3 twice?',
  })

  expect(await listMessages(base, singer.token, room.id, 0)).toEqual({
    data: [message],
    oldestId: message.id,
    proposals: [],
    programProposals: [],
  })
  expect(
    (await listMessages(base, singer.token, room.id, message.id)).data,
  ).toEqual([])

  // HTML is kept as the text it is; the page shows it as text.
  const html = await sendMessage(
    base,
    singer.token,
    room.id,
    '<img src=x onerror=alert(1)>',
  )
  expect(JSON.parse(html.body).data.text).toBe('<img src=x onerror=alert(1)>')

  const badAfter = await chatCall(
    base,
    singer.token,
    'GET',
    `/api/chat/rooms/${room.id}/messages?after=x`,
  )
  expect(badAfter.status).toBe(400)
  const noRoom = await sendMessage(base, singer.token, 999_999, 'Hello')
  expect(noRoom.status).toBe(404)
})

test('a message is 1 to 500 characters of text', async ({
  request,
  baseURL,
}) => {
  const base = baseURL as string
  const room = await addRoom(request, `E2E Lengths ${Date.now()}`)
  rooms.push(room)
  const singer = await addChatUser(request, ['chat.use'], createdUsers)
  for (const text of ['', '   ', 42, null, 'x'.repeat(501)]) {
    expect(
      (await sendMessage(base, singer.token, room.id, text)).status,
      String(text),
    ).toBe(400)
  }
  expect(
    (await sendMessage(base, singer.token, room.id, 'x'.repeat(500))).status,
  ).toBe(201)
})

test('at most 5 messages in 10 seconds per user', async ({
  request,
  baseURL,
}) => {
  const base = baseURL as string
  const room = await addRoom(request, `E2E Rate ${Date.now()}`)
  rooms.push(room)
  const singer = await addChatUser(request, ['chat.use'], createdUsers)
  const other = await addChatUser(request, ['chat.use'], createdUsers)
  for (let n = 1; n <= 5; n++) {
    expect(
      (await sendMessage(base, singer.token, room.id, `Message ${n}`)).status,
    ).toBe(201)
  }
  const refused = await sendMessage(base, singer.token, room.id, 'Message 6')
  expect(refused.status).toBe(429)
  expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0)
  // Someone else still writes.
  expect((await sendMessage(base, other.token, room.id, 'Ok')).status).toBe(201)
})
