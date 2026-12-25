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
import { lanBaseUrl } from './helpers/lan-address'
import { rawRequest } from './helpers/raw-request'

/**
 * The chat's rooms: `chat.manage` makes, renames, clears and deletes them
 * and shares one with a guest by a secret link; `chat.use` reads and writes
 * in every room, never more. A guest's token opens the guest routes of its
 * own room only, and stops with a revoke. (Expired links and the last
 * room: chat-seed-retention.api.spec.ts.)
 */

const createdUsers: number[] = []
const rooms: ChatRoom[] = []

test.afterAll(async ({ request }) => {
  await deleteRooms(request, rooms)
  for (const id of createdUsers) await request.delete(`/api/users/${id}`)
})

async function ownRoom(request: Parameters<typeof addRoom>[0], name: string) {
  const room = await addRoom(request, `${name} ${Date.now()}`)
  rooms.push(room)
  return room
}

/** A guest link to a room: its id and token. */
async function makeLink(base: string, token: string, roomId: number) {
  const made = await chatCall(
    base,
    token,
    'POST',
    `/api/chat/rooms/${roomId}/links`,
  )
  expect(made.status).toBe(201)
  return JSON.parse(made.body).data as {
    id: string
    token: string
    expiresAt: number
    endpoints: {
      internet: unknown
      network: { addresses: string[]; port: number }
    }
  }
}

/** A guest's request, by the LAN (a device on the church network). */
function asGuest(token: string, method: string, path: string, body?: unknown) {
  return chatCall(lanBaseUrl(), token, method, path, body)
}

test('a manager makes, renames and deletes a room; messages stay in their room', async ({
  request,
  baseURL,
}) => {
  const base = baseURL as string
  const manager = await addChatUser(
    request,
    ['chat.use', 'chat.manage'],
    createdUsers,
  )

  const made = await chatCall(base, manager.token, 'POST', '/api/chat/rooms', {
    name: '  E2E Youth  ',
  })
  expect(made.status).toBe(201)
  const youth = JSON.parse(made.body).data as ChatRoom
  rooms.push(youth)
  expect(youth.name).toBe('E2E Youth')
  for (const name of ['', '  ', 7, 'x'.repeat(41)]) {
    const bad = await chatCall(base, manager.token, 'POST', '/api/chat/rooms', {
      name,
    })
    expect(bad.status, String(name)).toBe(400)
  }

  const renamed = await chatCall(
    base,
    manager.token,
    'PATCH',
    `/api/chat/rooms/${youth.id}`,
    { name: 'E2E Youth group' },
  )
  expect(renamed.status).toBe(200)
  expect(JSON.parse(renamed.body).data.name).toBe('E2E Youth group')

  const other = await ownRoom(request, 'E2E Choir')
  await sendMessage(base, manager.token, youth.id, 'Only for the youth')
  await sendMessage(base, manager.token, other.id, 'Only for the choir')
  const texts = async (roomId: number) =>
    (await listMessages(base, manager.token, roomId)).data.map((m) => m.text)
  expect(await texts(youth.id)).toEqual(['Only for the youth'])
  expect(await texts(other.id)).toEqual(['Only for the choir'])

  const listed = JSON.parse(
    (await chatCall(base, manager.token, 'GET', '/api/chat/rooms')).body,
  ).data as (ChatRoom & { last: { id: number } | null })[]
  const youthListed = listed.find((room) => room.id === youth.id)
  expect(youthListed?.name).toBe('E2E Youth group')
  expect(youthListed?.last?.id).toBeGreaterThan(0)

  const deleted = await chatCall(
    base,
    manager.token,
    'DELETE',
    `/api/chat/rooms/${youth.id}`,
  )
  expect(deleted.status).toBe(200)
  const gone = await chatCall(
    base,
    manager.token,
    'GET',
    `/api/chat/rooms/${youth.id}/messages`,
  )
  expect(gone.status).toBe(404)
  expect(await texts(other.id)).toEqual(['Only for the choir'])
})

test('clearing empties that room alone, for everyone', async ({
  request,
  baseURL,
}) => {
  const base = baseURL as string
  const manager = await addChatUser(
    request,
    ['chat.use', 'chat.manage'],
    createdUsers,
  )
  const cleared = await ownRoom(request, 'E2E Clear')
  const kept = await ownRoom(request, 'E2E Keep')
  await sendMessage(base, manager.token, cleared.id, 'Goes')
  await sendMessage(base, manager.token, kept.id, 'Stays')
  const before = await listMessages(base, manager.token, cleared.id)
  expect(before.oldestId).not.toBeNull()

  const res = await chatCall(
    base,
    manager.token,
    'DELETE',
    `/api/chat/rooms/${cleared.id}/messages`,
  )
  expect(res.status).toBe(200)
  expect(JSON.parse(res.body).data.cleared).toBe(1)
  // A page holding the old messages learns they are gone (oldestId null).
  expect(
    await listMessages(base, manager.token, cleared.id, before.data[0].id),
  ).toEqual({
    data: [],
    oldestId: null,
    proposals: [],
    programProposals: [],
  })
  expect(
    (await listMessages(base, manager.token, kept.id)).data.map((m) => m.text),
  ).toEqual(['Stays'])
  // The room stays, and takes new messages.
  expect(
    (await sendMessage(base, manager.token, cleared.id, 'Again')).status,
  ).toBe(201)
})

test('with chat.use alone, the rooms are read and written, never managed', async ({
  request,
  baseURL,
}) => {
  const base = baseURL as string
  const singer = await addChatUser(request, ['chat.use'], createdUsers)
  const room = await ownRoom(request, 'E2E Singer')
  expect(
    (await chatCall(base, singer.token, 'GET', '/api/chat/rooms')).status,
  ).toBe(200)
  expect((await sendMessage(base, singer.token, room.id, 'Hi')).status).toBe(
    201,
  )

  const refused: [string, string, unknown?][] = [
    ['POST', '/api/chat/rooms', { name: 'Mine' }],
    ['PATCH', `/api/chat/rooms/${room.id}`, { name: 'Mine' }],
    ['DELETE', `/api/chat/rooms/${room.id}`],
    ['DELETE', `/api/chat/rooms/${room.id}/messages`],
    ['GET', `/api/chat/rooms/${room.id}/links`],
    ['POST', `/api/chat/rooms/${room.id}/links`],
    ['DELETE', '/api/chat/links/any'],
  ]
  for (const [method, path, body] of refused) {
    const res = await chatCall(base, singer.token, method, path, body)
    expect(res.status, `${method} ${path}`).toBe(403)
  }
  expect((await listMessages(base, singer.token, room.id)).data).toHaveLength(1)
})

test('a guest link opens one room to read and write, nothing else, until revoked', async ({
  request,
  baseURL,
}) => {
  const base = baseURL as string
  const manager = await addChatUser(
    request,
    ['chat.use', 'chat.manage'],
    createdUsers,
  )
  const shared = await ownRoom(request, 'E2E Shared')
  const other = await ownRoom(request, 'E2E Private')
  await sendMessage(base, manager.token, shared.id, 'Welcome')
  await sendMessage(base, manager.token, other.id, 'Team only')

  const link = await makeLink(base, manager.token, shared.id)
  expect(link.token).toMatch(/^cht_[\w-]{22}$/)
  const days = (link.expiresAt - Date.now()) / 86_400_000
  expect(days).toBeGreaterThan(29.9)
  expect(days).toBeLessThanOrEqual(30)
  expect(link.endpoints.network.port).toBeGreaterThan(0)
  // Listed without its token; only its hash is kept.
  const listed = await chatCall(
    base,
    manager.token,
    'GET',
    `/api/chat/rooms/${shared.id}/links`,
  )
  expect(
    JSON.parse(listed.body).data.map((l: { id: string }) => l.id),
  ).toContain(link.id)
  expect(listed.body).not.toContain(link.token)

  const room = await asGuest(link.token, 'GET', '/api/chat/guest/room')
  expect(room.status).toBe(200)
  expect(JSON.parse(room.body).data).toMatchObject({
    room: { id: shared.id, name: shared.name },
    expiresAt: link.expiresAt,
  })
  const read = JSON.parse(
    (await asGuest(link.token, 'GET', '/api/chat/guest/messages')).body,
  )
  expect(read.data.map((m: ChatMessage) => m.text)).toEqual(['Welcome'])
  // Never the team's user ids.
  expect(read.data.every((m: ChatMessage) => m.senderId === null)).toBe(true)

  const written = await asGuest(
    link.token,
    'POST',
    '/api/chat/guest/messages',
    {
      name: '  Ana  ',
      text: ' Hello from outside ',
    },
  )
  expect(written.status).toBe(201)
  expect(JSON.parse(written.body).data).toMatchObject({
    roomId: shared.id,
    senderName: 'Ana',
    guest: true,
    text: 'Hello from outside',
  })
  for (const body of [
    { text: 'No name' },
    { name: '', text: 'Empty name' },
    { name: 'x'.repeat(41), text: 'Long name' },
    { name: 'Ana', text: '' },
    { name: 'Ana', text: 'x'.repeat(501) },
  ]) {
    const bad = await asGuest(
      link.token,
      'POST',
      '/api/chat/guest/messages',
      body,
    )
    expect(bad.status, JSON.stringify(body)).toBe(400)
  }
  // The team sees it, marked as a guest's.
  const seen = (await listMessages(base, manager.token, shared.id)).data.at(-1)
  expect(seen).toMatchObject({ senderName: 'Ana', guest: true, senderId: null })

  // The token opens nothing else: no other room, no team route, no app data.
  for (const [method, path] of [
    ['GET', '/api/chat/rooms'],
    ['GET', `/api/chat/rooms/${other.id}/messages`],
    ['POST', `/api/chat/rooms/${shared.id}/messages`],
    ['GET', '/api/songs'],
    ['GET', '/api/users'],
    ['GET', '/api/settings/app_settings/language'],
  ]) {
    const res = await asGuest(
      link.token,
      method,
      path,
      method === 'POST' ? { text: 'x' } : undefined,
    )
    expect([401, 403], `${method} ${path}`).toContain(res.status)
  }
  const me = await asGuest(link.token, 'GET', '/api/auth/me')
  expect(JSON.parse(me.body).data ?? null).toBeNull()
  // A cookie-less request on this machine stays a display, the token adds nothing.
  const local = await chatCall(
    base,
    link.token,
    'GET',
    `/api/chat/rooms/${other.id}/messages`,
  )
  expect(local.status).toBe(403)
  expect(local.body).not.toContain('Team only')
  // A made-up or missing token, alike.
  for (const token of [
    '',
    'cht_madeupmadeupmadeupma',
    link.token.slice(0, -1),
  ]) {
    const res = await rawRequest(lanBaseUrl(), '/api/chat/guest/messages', {
      headers: token ? { 'X-User-Auth': token } : {},
    })
    expect(res.status, token).toBe(401)
  }

  const revoked = await chatCall(
    base,
    manager.token,
    'DELETE',
    `/api/chat/links/${link.id}`,
  )
  expect(revoked.status).toBe(200)
  for (const [method, path] of [
    ['GET', '/api/chat/guest/room'],
    ['GET', '/api/chat/guest/messages'],
    ['POST', '/api/chat/guest/messages'],
  ]) {
    const res = await asGuest(
      link.token,
      method,
      path,
      method === 'POST' ? { name: 'Ana', text: 'Still here?' } : undefined,
    )
    expect(res.status, `${method} ${path}`).toBe(401)
  }
})

test('a link’s guests write at most 5 messages in 10 seconds', async ({
  request,
}) => {
  const room = await ownRoom(request, 'E2E Guest rate')
  const made = await request.post(`/api/chat/rooms/${room.id}/links`)
  const { token } = (await made.json()).data
  for (let n = 1; n <= 5; n++) {
    const res = await asGuest(token, 'POST', '/api/chat/guest/messages', {
      name: n % 2 ? 'Ana' : 'Ion',
      text: `Message ${n}`,
    })
    expect(res.status).toBe(201)
  }
  const refused = await asGuest(token, 'POST', '/api/chat/guest/messages', {
    name: 'Someone else',
    text: 'Message 6',
  })
  expect(refused.status).toBe(429)
  expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0)
  // The team still writes there.
  expect(
    (
      await request.post(`/api/chat/rooms/${room.id}/messages`, {
        data: { text: 'Ok' },
      })
    ).status(),
  ).toBe(201)
})

test('deleting a room revokes its guest links', async ({ request }) => {
  const room = await addRoom(request, `E2E Deleted with link ${Date.now()}`)
  const { token } = (
    await (await request.post(`/api/chat/rooms/${room.id}/links`)).json()
  ).data
  expect((await asGuest(token, 'GET', '/api/chat/guest/room')).status).toBe(200)
  expect((await request.delete(`/api/chat/rooms/${room.id}`)).status()).toBe(
    200,
  )
  expect((await asGuest(token, 'GET', '/api/chat/guest/room')).status).toBe(401)
})

test('what someone sent from one device is unread on their other one, never on that one', async ({
  request,
  baseURL,
}) => {
  const base = baseURL as string
  const room = await ownRoom(request, 'E2E Unread devices')
  const { token } = await addChatUser(request, ['chat.use'], createdUsers)
  const send = (body: { text: string; device?: string }) =>
    chatCall(base, token, 'POST', `/api/chat/rooms/${room.id}/messages`, body)
  const seenFrom = async (device?: string) => {
    const query = new URLSearchParams({ read: `${room.id}:0` })
    if (device) query.set('device', device)
    const res = await chatCall(base, token, 'GET', `/api/chat/rooms?${query}`)
    expect(res.status).toBe(200)
    const listed = (
      JSON.parse(res.body).data as (ChatRoom & {
        unread: number
        last: { own: boolean }
      })[]
    ).find((one) => one.id === room.id)
    return { unread: listed?.unread, own: listed?.last.own }
  }

  // A page from before devices had ids: theirs everywhere, as it was.
  expect((await send({ text: 'From an old page' })).status).toBe(201)
  expect(await seenFrom('phone')).toEqual({ unread: 0, own: true })
  expect((await send({ text: 'On my way', device: 'phone' })).status).toBe(201)
  expect(await seenFrom('phone')).toEqual({ unread: 0, own: true })
  expect(await seenFrom('pc')).toEqual({ unread: 1, own: false })
  expect(await seenFrom()).toEqual({ unread: 0, own: true })

  for (const bad of ['a b', 'x'.repeat(65)]) {
    expect((await send({ text: 'Bad', device: bad })).status, bad).toBe(400)
    const listed = await chatCall(
      base,
      token,
      'GET',
      `/api/chat/rooms?device=${encodeURIComponent(bad)}`,
    )
    expect(listed.status, bad).toBe(400)
  }
})

test('the rooms list counts what the reader hasn’t read, never their own', async ({
  request,
  baseURL,
}) => {
  const base = baseURL as string
  const room = await ownRoom(request, 'E2E Unread count')
  const reader = await addChatUser(request, ['chat.use'], createdUsers)
  const writer = await addChatUser(request, ['chat.use'], createdUsers)
  const sent = []
  for (const text of ['One', 'Two', 'Three']) {
    const res = await sendMessage(base, writer.token, room.id, text)
    sent.push(JSON.parse(res.body).data as ChatMessage)
  }
  await sendMessage(base, reader.token, room.id, 'Mine')
  await asGuest(
    (
      await makeLink(
        base,
        (
          await addChatUser(request, ['chat.use', 'chat.manage'], createdUsers)
        ).token,
        room.id,
      )
    ).token,
    'POST',
    '/api/chat/guest/messages',
    { name: 'Ana', text: 'From a guest' },
  )

  const listed = async (read?: string) => {
    const query = read === undefined ? '' : `?read=${encodeURIComponent(read)}`
    const res = await chatCall(
      base,
      reader.token,
      'GET',
      `/api/chat/rooms${query}`,
    )
    expect(res.status).toBe(200)
    const rooms = JSON.parse(res.body).data as (ChatRoom & {
      unread: number
      last: { text: string; senderName: string; guest: boolean }
    })[]
    return rooms.find((r) => r.id === room.id)
  }
  // No mark on a new device: the last 12 hours, the writer's 3 and the guest's.
  const fresh = await listed()
  expect(fresh?.unread).toBe(4)
  expect(fresh?.last).toMatchObject({
    text: 'From a guest',
    senderName: 'Ana',
    guest: true,
  })
  expect((await listed(`${room.id}:${sent[0].id}`))?.unread).toBe(3)
  expect((await listed(`${room.id}:${sent[2].id}`))?.unread).toBe(1)
  // The writer's own three never count for them.
  const writerView = await chatCall(
    base,
    writer.token,
    'GET',
    `/api/chat/rooms?read=${room.id}:0`,
  )
  const forWriter = (
    JSON.parse(writerView.body).data as (ChatRoom & { unread: number })[]
  ).find((r) => r.id === room.id)
  expect(forWriter?.unread).toBe(2)
  for (const bad of ['x', '1:', '1:2,', `${room.id}:a`]) {
    const res = await chatCall(
      base,
      reader.token,
      'GET',
      `/api/chat/rooms?read=${encodeURIComponent(bad)}`,
    )
    expect(res.status, bad).toBe(400)
  }
})
