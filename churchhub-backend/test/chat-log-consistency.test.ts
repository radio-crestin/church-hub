import { describe, expect, test } from 'bun:test'
import { chatPageKey } from '../src/chat/chatPageKey'
import { chatTailGeneration, forgetChatTail, loadChatTail, rememberChatTail } from '../src/chat/chatTailCache'
import { readChatPage } from '../src/chat/readChatPage'
import type { ChatPage } from '../src/chat/types'
import { writeChatPage } from '../src/chat/writeChatPage'
import { createRedisHub } from '../src/node/createRedisHub'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { append, chatChurch, list, messageId, messagesOf, useChatHarness } from './support/chatHarness'
import { createFakeRedis } from './support/fakeRedis'
import { live, send } from './support/liveHarness'

/**
 * The chat log stays writable and consistent when clears race each other
 * or stop midway, when answers come back out of order, and when a long
 * poll's subscription is still on its way (CH-245 review). Run with
 * `bun test` from churchhub-backend/.
 */
useChatHarness()

type Listed = { messages: { seq: number }[]; cursor: number; oldestSeq: number }
const listed = async (response: Response) => {
  expect(response.status).toBe(200)
  return (await response.json()) as Listed
}
const pageNames = (churchId: string) =>
  [...live.s3.objects.keys()]
    .filter((key) => key.includes(`/chat/${churchId}/`))
    .map((key) => key.split('/').at(-1))
    .sort()
const clear = (churchId: string, manager: string) => send(messagesOf(churchId), 'DELETE', manager)
const seqOf = async (response: Response) => ((await response.json()) as { seq: number }).seq

/** Closes the church's page `firstSeq`, as a clear (on another replica) does first. */
async function closePage(churchId: string, firstSeq: number) {
  const store = createSyncStore(live.env)
  const key = chatPageKey(churchId, firstSeq)
  const found = (await readChatPage(store, key))!
  expect(await writeChatPage(store, key, { ...found.page, closed: true }, found.etag)).not.toBeNull()
  forgetChatTail(churchId)
}

/** Writes the empty page after `lastSeq`, as a clear does next (closed: as an earlier version left it). */
async function emptyPage(churchId: string, lastSeq: number, closed = false) {
  const page: ChatPage = { messages: [], lastSeq, carried: [], closed }
  const store = createSyncStore(live.env)
  expect(await writeChatPage(store, chatPageKey(churchId, lastSeq + 1), page, null)).not.toBeNull()
  forgetChatTail(churchId)
}

describe('clears', () => {
  test('two clears at once leave the chat writable', async () => {
    const { churchId, member, manager } = await chatChurch()
    for (let index = 0; index < 3; index++) await append(churchId, member)
    expect((await Promise.all([clear(churchId, manager), clear(churchId, manager)])).map((r) => r.status)).toEqual([
      204, 204,
    ])
    expect(pageNames(churchId)).toEqual(['000000000004.bin'])
    expect(await seqOf(await append(churchId, member))).toBe(4)
    // A clear of the cleared chat, twice at once, then messages again.
    await Promise.all([clear(churchId, manager), clear(churchId, manager)])
    await Promise.all([clear(churchId, manager), clear(churchId, manager)])
    expect(await seqOf(await append(churchId, member))).toBe(5)
    expect((await listed(await list(churchId, member))).messages.map((m) => m.seq)).toEqual([5])
  })

  test('a clear that stopped before deleting: the next one finishes it, messages go on', async () => {
    const { churchId, member, manager } = await chatChurch()
    for (let index = 0; index < 3; index++) await append(churchId, member)
    await closePage(churchId, 1)
    await emptyPage(churchId, 3)
    expect((await clear(churchId, manager)).status).toBe(204)
    expect(pageNames(churchId)).toEqual(['000000000004.bin'])
    const answer = await append(churchId, member)
    expect(answer.status).toBe(201)
    expect(await seqOf(answer)).toBe(4)
    expect(await listed(await list(churchId, member))).toMatchObject({ messages: [{ seq: 4 }], oldestSeq: 4 })
  })

  test('an empty page left closed by an earlier clear still takes messages and clears', async () => {
    const { churchId, member, manager } = await chatChurch()
    for (let index = 0; index < 3; index++) await append(churchId, member)
    await closePage(churchId, 1)
    await emptyPage(churchId, 3, true)
    expect(await seqOf(await append(churchId, member))).toBe(4)
    expect(await seqOf(await append(churchId, member))).toBe(5)
    expect((await clear(churchId, manager)).status).toBe(204)
    expect(pageNames(churchId)).toEqual(['000000000006.bin'])
    expect(await seqOf(await append(churchId, member))).toBe(6)
  })
})

describe('resends', () => {
  test('a resend of a cleared message is a new message, wherever the clear stood', async () => {
    const { churchId, member, manager } = await chatChurch()
    const first = messageId()
    await append(churchId, member, { messageId: first })
    expect((await clear(churchId, manager)).status).toBe(204)
    const again = await append(churchId, member, { messageId: first })
    expect(again.status).toBe(201)
    expect(await seqOf(again)).toBe(2)

    // A message comes while a clear is midway (its page closed, not deleted yet):
    // the page it starts carries no reference to the cleared ones.
    const second = messageId()
    expect(await seqOf(await append(churchId, member, { messageId: second }))).toBe(3)
    await closePage(churchId, 2)
    expect(await seqOf(await append(churchId, member))).toBe(4)
    // The clear goes on: its empty page is there already, it deletes the pages before.
    await createSyncStore(live.env).states.delete(chatPageKey(churchId, 2))
    forgetChatTail(churchId)
    expect((await listed(await list(churchId, member))).oldestSeq).toBe(4)
    const resent = await append(churchId, member, { messageId: second })
    expect(resent.status).toBe(201)
    expect(await seqOf(resent)).toBe(5)
  })
})

describe('the tail cache', () => {
  test('a tail answered late never replaces a newer one', async () => {
    const churchId = `late-${messageId()}`
    const tail = (lastSeq: number) => ({
      keys: [chatPageKey(churchId, 1)],
      page: { messages: [], lastSeq, carried: [], closed: false },
      etag: `"${lastSeq}"`,
    })
    rememberChatTail(churchId, tail(2), chatTailGeneration())
    rememberChatTail(churchId, tail(1), chatTailGeneration())
    const kept = await loadChatTail(createSyncStore(live.env), churchId)
    expect(kept.page?.lastSeq).toBe(2)
  })

  test('a write that a clear overtook leaves no stale tail behind', async () => {
    const churchId = `overtaken-${messageId()}`
    const since = chatTailGeneration()
    forgetChatTail(churchId)
    const page = { messages: [], lastSeq: 9, carried: [], closed: false }
    rememberChatTail(churchId, { keys: [chatPageKey(churchId, 1)], page, etag: '"9"' }, since)
    const read = await loadChatTail(createSyncStore(live.env), churchId)
    expect(read.page).toBeNull()
  })
})

describe('long polls', () => {
  test('a poll whose subscription is still on its way to Redis misses no message', async () => {
    live.env = { ...live.env, SHARED_SCREENS_HUB: createRedisHub(createFakeRedis({ subscribeMs: 200 }).client) }
    const { churchId, member, other } = await chatChurch()
    await append(churchId, member)
    const started = Date.now()
    const waiting = list(churchId, other, '?after=1&wait=5')
    await Bun.sleep(50)
    await append(churchId, member)
    expect((await listed(await waiting)).messages.map((m) => m.seq)).toEqual([2])
    expect(Date.now() - started).toBeLessThan(2_000)
  })

  test('a poll passing its oldestSeq learns at once of a clear made before it', async () => {
    const { churchId, member, manager } = await chatChurch()
    await append(churchId, member)
    const { oldestSeq } = await listed(await list(churchId, member))
    expect((await clear(churchId, manager)).status).toBe(204)
    const started = Date.now()
    const answer = await listed(await list(churchId, member, `?after=1&wait=20&oldestSeq=${oldestSeq}`))
    expect(answer).toMatchObject({ messages: [], oldestSeq: 2 })
    expect(Date.now() - started).toBeLessThan(1_000)
    // With nothing new since, it waits as before.
    const quiet = Date.now()
    await listed(await list(churchId, member, '?after=1&wait=1&oldestSeq=2'))
    expect(Date.now() - quiet).toBeGreaterThanOrEqual(900)
  })
})
