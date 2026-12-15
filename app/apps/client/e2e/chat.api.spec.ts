import { type APIRequestContext, expect, test } from '@playwright/test'

import { rawRequest } from './helpers/raw-request'

/**
 * Messages between the worship team and the control room: whoever has
 * `chat.use` reads and sends plain text, 1 to 500 characters, at most 5 in
 * 10 seconds; the list gives what came after the last message a page has.
 * (Who is refused: route-permissions.api.spec.ts. The seed and the 30-day
 * cleanup: chat-seed-retention.api.spec.ts.)
 */

interface ChatMessage {
  id: number
  senderId: number | null
  senderName: string
  text: string
  createdAt: number
}

const createdUsers: number[] = []

async function addUser(request: APIRequestContext, permissions: string[]) {
  const name = `E2E Chat ${permissions.join(' ')} ${Date.now()}`
  const created = await request.post('/api/users', {
    data: { name, permissions },
  })
  expect(created.ok()).toBe(true)
  const { data } = await created.json()
  createdUsers.push(data.user.id)
  return { id: data.user.id as number, name, token: data.token as string }
}

function send(base: string, token: string, text: unknown) {
  return rawRequest(base, '/api/chat/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-User-Auth': token },
    body: JSON.stringify({ text }),
  })
}

async function list(base: string, token: string, after?: number) {
  const query = after === undefined ? '' : `?after=${after}`
  const res = await rawRequest(base, `/api/chat/messages${query}`, {
    headers: { 'X-User-Auth': token },
  })
  expect(res.status).toBe(200)
  return (JSON.parse(res.body) as { data: ChatMessage[] }).data
}

test.afterAll(async ({ request }) => {
  for (const id of createdUsers) await request.delete(`/api/users/${id}`)
})

test('a message is sent with its sender, checked, and rate limited', async ({
  request,
  baseURL,
}) => {
  await test.step('a message is sent with its sender, listed after the last one a page has', async () => {
    const base = baseURL as string
    const singer = await addUser(request, ['songs.view', 'chat.use'])
    const before = (await list(base, singer.token)).at(-1)?.id ?? 0

    const sent = await send(
      base,
      singer.token,
      '  Can we sing verse 3 twice?  ',
    )
    expect(sent.status).toBe(201)
    const message = (JSON.parse(sent.body) as { data: ChatMessage }).data
    expect(message).toMatchObject({
      senderId: singer.id,
      senderName: singer.name,
      text: 'Can we sing verse 3 twice?',
    })

    expect(await list(base, singer.token, before)).toEqual([message])
    expect(await list(base, singer.token, message.id)).toEqual([])
    expect((await list(base, singer.token)).at(-1)).toEqual(message)

    // HTML is kept as the text it is; the page shows it as text.
    const html = await send(base, singer.token, '<img src=x onerror=alert(1)>')
    expect(JSON.parse(html.body).data.text).toBe('<img src=x onerror=alert(1)>')

    const badAfter = await rawRequest(base, '/api/chat/messages?after=x', {
      headers: { 'X-User-Auth': singer.token },
    })
    expect(badAfter.status).toBe(400)
  })
  await test.step('a message is 1 to 500 characters of text', async () => {
    const base = baseURL as string
    const singer = await addUser(request, ['chat.use'])
    for (const text of ['', '   ', 42, null, 'x'.repeat(501)]) {
      expect((await send(base, singer.token, text)).status, String(text)).toBe(
        400,
      )
    }
    expect((await send(base, singer.token, 'x'.repeat(500))).status).toBe(201)
  })
  await test.step('at most 5 messages in 10 seconds per user', async () => {
    const base = baseURL as string
    const singer = await addUser(request, ['chat.use'])
    const other = await addUser(request, ['chat.use'])
    for (let n = 1; n <= 5; n++) {
      expect((await send(base, singer.token, `Message ${n}`)).status).toBe(201)
    }
    const refused = await send(base, singer.token, 'Message 6')
    expect(refused.status).toBe(429)
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0)
    // Someone else still writes.
    expect((await send(base, other.token, 'Ok')).status).toBe(201)
  })
})
