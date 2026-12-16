import { describe, expect, test } from 'bun:test'
import { capChatLog } from '../src/chat/capChatLog'
import { chatPageKey } from '../src/chat/chatPageKey'
import { forgetChatTail } from '../src/chat/chatTailCache'
import { CHAT_CHURCH_MAX_BYTES, CHAT_CIPHERTEXT_MAX_BYTES, CHAT_PAGE_MAX_MESSAGES } from '../src/chat/constants'
import { setChatLogEnabled } from '../src/chat/setChatLogEnabled'
import { createMemoryRateLimiter } from '../src/node/createMemoryRateLimiter'
import { revokeDevice } from '../src/sync/revokeDevice'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import type { Bindings } from '../src/types'
import {
  append,
  chatChurch,
  ciphertext,
  list,
  messageId,
  messagesOf,
  useChatHarness,
} from './support/chatHarness'
import { call, live, liveEnv, send, STATE_BUCKET } from './support/liveHarness'

/**
 * The encrypted chat log (CH-245): the backend stores each church's sealed
 * messages in order, in the private states bucket, and can't read them.
 * Device tokens as /sync, off until a super admin turns it on, 4 KiB a
 * message, a resend stored once, a long poll for new ones. Run with
 * `bun test` from churchhub-backend/.
 */
useChatHarness()

type Listed = {
  messages: { seq: number; messageId: string; userId: string | null; keyId: string; ciphertext: string; at: number }[]
  cursor: number
  oldestSeq: number
  more: boolean
}
const listed = async (response: Response) => {
  expect(response.status).toBe(200)
  return (await response.json()) as Listed
}

describe('append and list', () => {
  test('messages get seqs in order and come back as sent, without the device', async () => {
    const { churchId, member, other, pc } = await chatChurch()
    const sent = [ciphertext(10), ciphertext(20), ciphertext(30)]
    const first = await append(churchId, member, { messageId: 'first-msg', keyId: 'k1', ciphertext: sent[0] })
    expect(first.status).toBe(201)
    expect(await first.json()).toMatchObject({ seq: 1, duplicate: false })
    expect((await append(churchId, other, { ciphertext: sent[1] })).status).toBe(201)
    expect((await append(churchId, pc, { ciphertext: sent[2], keyId: 'k2' })).status).toBe(201)

    const all = await listed(await list(churchId, other))
    expect(all.messages.map((m) => [m.seq, m.ciphertext])).toEqual([[1, sent[0]], [2, sent[1]], [3, sent[2]]])
    expect(all.messages[0]).toMatchObject({ messageId: 'first-msg', keyId: 'k1', userId: 'member' })
    expect(all.messages[2]).toMatchObject({ keyId: 'k2', userId: null })
    expect(all.messages[0]).not.toHaveProperty('deviceId')
    expect(all).toMatchObject({ cursor: 3, oldestSeq: 1, more: false })

    const after = await listed(await list(churchId, member, '?after=2'))
    expect(after.messages.map((m) => m.seq)).toEqual([3])
    expect((await list(churchId, member)).headers.get('Cache-Control')).toBe('no-store')
  })

  test('the bucket holds only sealed pages under chat/<church>/: no ciphertext or id in clear', async () => {
    const { churchId, member } = await chatChurch()
    await append(churchId, member, { messageId: 'clear-text-id', ciphertext: ciphertext(40) })
    const keys = [...live.s3.objects.keys()].filter((key) => key.startsWith(`${STATE_BUCKET}/chat/`))
    expect(keys).toEqual([`${STATE_BUCKET}/chat/${churchId}/000000000001.bin`])
    const stored = new TextDecoder().decode(live.s3.objects.get(keys[0])!)
    expect(stored).not.toContain('clear-text-id')
    expect(stored).not.toContain(ciphertext(40))
  })

  test('a resend of the same message id is stored once and answers its seq', async () => {
    const { churchId, member, other } = await chatChurch()
    const id = messageId()
    const first = (await (await append(churchId, member, { messageId: id })).json()) as { seq: number; at: number }
    await append(churchId, other)
    const again = await append(churchId, member, { messageId: id })
    expect(again.status).toBe(200)
    expect(await again.json()).toEqual({ seq: first.seq, at: first.at, duplicate: true })
    // Another device's message with the same id is its own.
    expect((await append(churchId, other, { messageId: id })).status).toBe(201)
    expect((await listed(await list(churchId, member))).messages).toHaveLength(3)
  })

  test('pages fill up and the next one starts: seqs, lists and resends go across them', async () => {
    const { churchId, member } = await chatChurch()
    const firstId = messageId()
    await append(churchId, member, { messageId: firstId })
    for (let index = 1; index < CHAT_PAGE_MAX_MESSAGES + 5; index++) await append(churchId, member)
    const keys = [...live.s3.objects.keys()].filter((key) => key.includes(`/chat/${churchId}/`))
    expect(keys.map((key) => key.split('/').at(-1))).toEqual(['000000000001.bin', '000000000101.bin'])
    // The first page's messages are carried by the second: a resend is still found.
    const resend = await append(churchId, member, { messageId: firstId })
    expect(await resend.json()).toMatchObject({ seq: 1, duplicate: true })
    const all = await listed(await list(churchId, member, '?after=95'))
    expect(all.messages.map((m) => m.seq)).toEqual([96, 97, 98, 99, 100, 101, 102, 103, 104, 105])
  })

  test('concurrent appends all land, each with its own seq', async () => {
    const { churchId, member, other } = await chatChurch()
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, index) => append(churchId, index % 2 ? member : other))
    )
    expect(results.map((r) => r.status)).toEqual(Array(12).fill(201))
    const seqs = (await listed(await list(churchId, member))).messages.map((m) => m.seq)
    expect(seqs).toEqual(Array.from({ length: 12 }, (_, index) => index + 1))
  })
})

describe('limits', () => {
  test('a ciphertext of 4 KiB is taken, one byte more is 413 too_large', async () => {
    const { churchId, member } = await chatChurch()
    expect((await append(churchId, member, { ciphertext: ciphertext(CHAT_CIPHERTEXT_MAX_BYTES) })).status).toBe(201)
    const over = await append(churchId, member, { ciphertext: ciphertext(CHAT_CIPHERTEXT_MAX_BYTES + 1) })
    expect(over.status).toBe(413)
    expect(await over.json()).toMatchObject({ code: 'too_large' })
    const huge = await append(churchId, member, { ciphertext: ciphertext(20_000) })
    expect(huge.status).toBe(413)
  })

  test('a malformed message or query is 400 invalid_request', async () => {
    const { churchId, member } = await chatChurch()
    for (const body of [
      { messageId: 'short' },
      { keyId: '' },
      { keyId: 'has space' },
      { ciphertext: 'not base64!' },
      { ciphertext: '' },
      { ciphertext: 'abcde' },
    ]) {
      const response = await append(churchId, member, body)
      expect(`${JSON.stringify(body)} ${response.status}`).toBe(`${JSON.stringify(body)} 400`)
    }
    for (const query of ['?after=-1', '?after=x', '?wait=26', '?wait=1.5']) {
      expect(`${query} ${(await list(churchId, member, query)).status}`).toBe(`${query} 400`)
    }
  })

  test('past the rate limit a device gets 429 rate_limited', async () => {
    const { churchId, member, other } = await chatChurch()
    live.env = { ...live.env, CHAT_RATE_LIMITER: createMemoryRateLimiter({ limit: 2, periodSeconds: 60 }) }
    expect((await append(churchId, member)).status).toBe(201)
    expect((await list(churchId, member)).status).toBe(200)
    const refused = await append(churchId, member)
    expect(refused.status).toBe(429)
    expect(refused.headers.get('Retry-After')).toBe('60')
    expect(await refused.json()).toMatchObject({ code: 'rate_limited' })
    // Per device: another one still sends.
    expect((await append(churchId, other)).status).toBe(201)
  })

  test('past its messages a minute a church gets 429, whichever device sends', async () => {
    const { churchId, member, other } = await chatChurch()
    live.env = { ...live.env, CHAT_CHURCH_RATE_LIMITER: createMemoryRateLimiter({ limit: 2, periodSeconds: 60 }) }
    expect((await append(churchId, member)).status).toBe(201)
    expect((await append(churchId, other)).status).toBe(201)
    const refused = await append(churchId, other)
    expect(refused.status).toBe(429)
    expect(await refused.json()).toMatchObject({ code: 'rate_limited' })
    // Reading isn't counted, and another church still sends.
    expect((await list(churchId, member)).status).toBe(200)
    const elsewhere = await chatChurch()
    expect((await append(elsewhere.churchId, elsewhere.member)).status).toBe(201)
  })

  test('past its size cap a church loses its oldest pages, never the newest', async () => {
    const { churchId, member } = await chatChurch()
    const ids: string[] = []
    for (let index = 0; index < 2 * CHAT_PAGE_MAX_MESSAGES + 1; index++) {
      ids.push(messageId())
      await append(churchId, member, { messageId: ids.at(-1) })
    }
    const store = createSyncStore(live.env)
    const newest = chatPageKey(churchId, 2 * CHAT_PAGE_MAX_MESSAGES + 1)
    const newestBytes = live.s3.objects.get(`${STATE_BUCKET}/${newest}`)!.length
    expect(CHAT_CHURCH_MAX_BYTES).toBe(100 * 1024 * 1024)
    expect([...(await capChatLog(store, churchId, newestBytes + 1))].map((key) => key.split('/').at(-1))).toEqual([
      '000000000001.bin',
      '000000000101.bin',
    ])
    expect([...(await capChatLog(store, churchId, 0))]).toEqual([])
    forgetChatTail(churchId)
    const left = await listed(await list(churchId, member))
    expect(left).toMatchObject({ oldestSeq: 2 * CHAT_PAGE_MAX_MESSAGES + 1 })
    expect(left.messages.map((m) => m.seq)).toEqual([2 * CHAT_PAGE_MAX_MESSAGES + 1])
    // A message of a dropped page, resent, is a new one: its old seq is gone.
    const resent = await append(churchId, member, { messageId: ids[CHAT_PAGE_MAX_MESSAGES + 50] })
    expect(resent.status).toBe(201)
  })
})

describe('who may', () => {
  test('no token, a bad one or another church’s: 401 on every route', async () => {
    const { churchId } = await chatChurch()
    const elsewhere = await chatChurch()
    for (const token of [undefined, 'chd_not-a-token', elsewhere.member]) {
      for (const method of ['GET', 'POST', 'DELETE']) {
        const response = await send(messagesOf(churchId), method, token as string, method === 'POST' ? {} : undefined)
        expect(`${method} ${response.status}`).toBe(`${method} 401`)
      }
    }
  })

  test('a removed device is refused at once', async () => {
    const { churchId, member, memberId } = await chatChurch()
    expect((await append(churchId, member)).status).toBe(201)
    await revokeDevice(createSyncStore(live.env), churchId, memberId)
    expect((await append(churchId, member)).status).toBe(401)
    expect((await list(churchId, member)).status).toBe(401)
  })

  test('with the switch off every route answers 403 chat_not_enabled', async () => {
    const { churchId, member, manager } = await chatChurch({ enabled: false })
    const refusals = [await append(churchId, member), await list(churchId, member), await send(messagesOf(churchId), 'DELETE', manager)]
    for (const response of refusals) {
      expect(response.status).toBe(403)
      expect(await response.json()).toMatchObject({ code: 'chat_not_enabled' })
    }
    await setChatLogEnabled(createSyncStore(live.env), churchId, true)
    expect((await append(churchId, member)).status).toBe(201)
    await setChatLogEnabled(createSyncStore(live.env), churchId, false)
    expect((await list(churchId, member)).status).toBe(403)
  })

  test('without chat.use nothing; clearing needs chat.manage', async () => {
    const { churchId, stranger, member } = await chatChurch()
    for (const response of [await append(churchId, stranger), await list(churchId, stranger)]) {
      expect(response.status).toBe(403)
      expect(await response.json()).toMatchObject({ code: 'forbidden', permission: 'chat.use' })
    }
    const clear = await send(messagesOf(churchId), 'DELETE', member)
    expect(clear.status).toBe(403)
    expect(await clear.json()).toMatchObject({ code: 'forbidden', permission: 'chat.manage' })
  })

  test('on the Cloudflare Worker (no hub) the routes answer 503 not_available', async () => {
    const { churchId, member } = await chatChurch()
    live.env = liveEnv() as Bindings
    const response = await list(churchId, member)
    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ code: 'not_available' })
  })
})

describe('long poll', () => {
  test('a waiting list call answers as soon as a message comes', async () => {
    const { churchId, member, other } = await chatChurch()
    await append(churchId, member)
    const started = Date.now()
    const waiting = list(churchId, other, '?after=1&wait=20')
    await Bun.sleep(100)
    await append(churchId, member, { ciphertext: ciphertext(5) })
    const answer = await listed(await waiting)
    expect(answer.messages.map((m) => m.seq)).toEqual([2])
    expect(Date.now() - started).toBeLessThan(2_000)
  })

  test('the church stays subscribed between a device’s polls, so no message falls between them', async () => {
    const { churchId, member, other } = await chatChurch()
    const waiting = list(churchId, other, '?wait=20')
    await Bun.sleep(50)
    await append(churchId, member)
    await listed(await waiting)
    expect(await live.env.SHARED_SCREENS_HUB!.viewers(`chat:${churchId}`)).toBe(1)
  })

  test('with nothing new it answers empty once its wait is over', async () => {
    const { churchId, member } = await chatChurch()
    await append(churchId, member)
    const started = Date.now()
    const answer = await listed(await list(churchId, member, '?after=1&wait=1'))
    expect(answer).toMatchObject({ messages: [], cursor: 1, more: false })
    expect(Date.now() - started).toBeGreaterThanOrEqual(900)
  })

  test('messages already there answer at once', async () => {
    const { churchId, member } = await chatChurch()
    await append(churchId, member)
    const started = Date.now()
    expect((await listed(await list(churchId, member, '?after=0&wait=20'))).messages).toHaveLength(1)
    expect(Date.now() - started).toBeLessThan(1_000)
  })

  test('a device removed while it waits gets 401, not the messages', async () => {
    const { churchId, member, memberId, other } = await chatChurch()
    const waiting = list(churchId, member, '?wait=20')
    await Bun.sleep(100)
    await revokeDevice(createSyncStore(live.env), churchId, memberId)
    await append(churchId, other)
    expect((await waiting).status).toBe(401)
  })
})

describe('clear', () => {
  test('a manager clears the chat: older messages are gone, seqs go on, waiting devices learn it', async () => {
    const { churchId, member, manager } = await chatChurch()
    for (let index = 0; index < CHAT_PAGE_MAX_MESSAGES + 3; index++) await append(churchId, member)
    const waiting = list(churchId, member, `?after=${CHAT_PAGE_MAX_MESSAGES + 3}&wait=20`)
    await Bun.sleep(100)
    expect((await send(messagesOf(churchId), 'DELETE', manager)).status).toBe(204)

    const woken = await listed(await waiting)
    expect(woken).toMatchObject({ messages: [], oldestSeq: CHAT_PAGE_MAX_MESSAGES + 4 })
    const keys = [...live.s3.objects.keys()].filter((key) => key.includes(`/chat/${churchId}/`))
    expect(keys.map((key) => key.split('/').at(-1))).toEqual(['000000000104.bin'])
    expect((await listed(await list(churchId, member))).messages).toEqual([])

    expect(await (await append(churchId, member)).json()).toMatchObject({ seq: CHAT_PAGE_MAX_MESSAGES + 4 })
    const after = await listed(await list(churchId, member))
    expect(after.messages.map((m) => m.seq)).toEqual([CHAT_PAGE_MAX_MESSAGES + 4])
    // Clearing twice, or an empty chat, is fine.
    expect((await send(messagesOf(churchId), 'DELETE', manager)).status).toBe(204)
    expect((await send(messagesOf(churchId), 'DELETE', manager)).status).toBe(204)
    const empty = await chatChurch()
    expect((await send(messagesOf(empty.churchId), 'DELETE', empty.manager)).status).toBe(204)
  })
})

test('the routes are in the OpenAPI spec', async () => {
  const spec = (await (await call('/sync/openapi.json')).json()) as { paths: Record<string, Record<string, unknown>> }
  expect(Object.keys(spec.paths['/chat/churches/{churchId}/messages'] ?? {}).sort()).toEqual(['delete', 'get', 'post'])
})
