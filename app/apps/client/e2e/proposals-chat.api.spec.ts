import { expect, test } from '@playwright/test'

import { addChatUser, chatCall } from './helpers/chat-api'
import { lanBaseUrl } from './helpers/lan-address'

/**
 * A proposal's card in the chat reaches only who may see the proposal, as
 * GET /api/proposals decides: who answers (control_room.control) sees all,
 * who proposes their own, and a song's needs songs.view. Anyone else with
 * chat.use gets neither the card nor its text, in the messages or in the
 * room list; a card never carries the proposer's user id.
 */

const createdUsers: number[] = []
let songId: number

test.beforeAll(async ({ request }) => {
  const song = await request.post('/api/songs', {
    data: {
      title: `E2E Hidden card ${Date.now()}`,
      slides: [{ content: '<p>Line</p>', sortOrder: 0 }],
    },
  })
  expect(song.ok()).toBe(true)
  songId = (await song.json()).data.id
})

test.afterAll(async ({ request }) => {
  for (const id of createdUsers) await request.delete(`/api/users/${id}`)
  await request.delete(`/api/songs/${songId}`)
})

const call = (token: string, method: string, path: string, body?: unknown) =>
  chatCall(lanBaseUrl(), token, method, path, body)

test('only who may see a proposal gets its card', async ({ request }) => {
  const proposer = await addChatUser(
    request,
    ['songs.view', 'control_room.propose', 'chat.use'],
    createdUsers,
  )
  const otherProposer = await addChatUser(
    request,
    ['songs.view', 'control_room.propose', 'chat.use'],
    createdUsers,
  )
  const member = await addChatUser(
    request,
    ['songs.view', 'chat.use'],
    createdUsers,
  )
  const blindOperator = await addChatUser(
    request,
    ['bible.view', 'control_room.control', 'chat.use'],
    createdUsers,
  )
  const operator = await addChatUser(
    request,
    ['songs.view', 'control_room.control', 'chat.use'],
    createdUsers,
  )
  const note = `Secret note ${Date.now()}`
  const sent = await call(proposer.token, 'POST', '/api/proposals', {
    target: { kind: 'song', songId },
    note,
  })
  expect(sent.status).toBe(201)
  const { id, title } = JSON.parse(sent.body).data as {
    id: string
    title: string
  }
  const rooms = JSON.parse(
    (await call(operator.token, 'GET', '/api/chat/rooms')).body,
  ).data as { id: number }[]
  const general = rooms[0]
  const messagesOf = (token: string) =>
    call(token, 'GET', `/api/chat/rooms/${general.id}/messages`)

  // Neither another proposer, nor a member, nor an operator without
  // songs.view gets the card, its title or its note.
  for (const reader of [otherProposer, member, blindOperator]) {
    const page = await messagesOf(reader.token)
    expect(page.status).toBe(200)
    expect(page.body).not.toContain(id)
    expect(page.body).not.toContain(note)
    expect(page.body).not.toContain(title)
    const list = await call(reader.token, 'GET', '/api/chat/rooms')
    expect(list.body).not.toContain(title)
  }

  // The proposer and the operator do, without the proposer's user id.
  for (const reader of [proposer, operator]) {
    const page = JSON.parse((await messagesOf(reader.token)).body)
    expect(
      page.data.some((m: { proposalId: string }) => m.proposalId === id),
    ).toBe(true)
    const card = page.proposals.find((p: { id: string }) => p.id === id)
    expect(card).toMatchObject({ id, title, note, state: 'waiting' })
    expect(card).not.toHaveProperty('proposedBy')
    expect(card).not.toHaveProperty('decidedAt')
  }
  const listed = JSON.parse(
    (await call(operator.token, 'GET', '/api/chat/rooms')).body,
  ).data as { id: number; last: { proposalId: string | null } | null }[]
  expect(listed.find((room) => room.id === general.id)?.last?.proposalId).toBe(
    id,
  )

  await request.post(`/api/proposals/${id}/dismiss`)
})
