import { describe, expect, setSystemTime, test, afterEach } from 'bun:test'
import { chatPageKey } from '../src/chat/chatPageKey'
import { CHAT_PAGE_MAX_MESSAGES, CHAT_RETENTION_MS } from '../src/chat/constants'
import { readChatPage } from '../src/chat/readChatPage'
import { runChatRetention } from '../src/chat/runChatRetention'
import { trimChatLog } from '../src/chat/trimChatLog'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import { append, chatChurch, list } from './support/chatHarness'
import { live, STATE_BUCKET } from './support/liveHarness'
import { useChatHarness } from './support/chatHarness'

/**
 * The chat log keeps messages 90 days (CH-245): the hourly job deletes
 * the pages they fill and trims the page they end in, the newest page
 * always staying so seqs go on; lists never answer older ones, even
 * before the job runs. Run with `bun test` from churchhub-backend/.
 */
useChatHarness()
afterEach(() => setSystemTime())

const DAY = 24 * 60 * 60 * 1000
const start = Date.UTC(2026, 0, 1)

const pagesOf = (churchId: string) =>
  [...live.s3.objects.keys()]
    .filter((key) => key.startsWith(`${STATE_BUCKET}/chat/${churchId}/`))
    .map((key) => key.split('/').at(-1))

const seqsOf = async (churchId: string, token: string) =>
  ((await (await list(churchId, token)).json()) as { messages: { seq: number }[] }).messages.map((m) => m.seq)

/** `count` messages sent at `at`. */
async function sendAt(churchId: string, token: string, at: number, count: number) {
  setSystemTime(new Date(at))
  for (let index = 0; index < count; index++) expect((await append(churchId, token)).status).toBe(201)
}

describe('the retention job', () => {
  test('deletes the pages of messages past 90 days and trims the page they end in', async () => {
    const { churchId, member } = await chatChurch()
    // Page 1 (1-100) and the first 5 of page 2 (101-105) are old; 106-110 are not.
    await sendAt(churchId, member, start, CHAT_PAGE_MAX_MESSAGES + 5)
    await sendAt(churchId, member, start + 30 * DAY, 5)
    expect(pagesOf(churchId)).toEqual(['000000000001.bin', '000000000101.bin'])

    const now = start + CHAT_RETENTION_MS + DAY
    setSystemTime(new Date(now))
    await runChatRetention(live.env, now)
    expect(pagesOf(churchId)).toEqual(['000000000101.bin'])
    expect(await seqsOf(churchId, member)).toEqual([106, 107, 108, 109, 110])
    const listed = (await (await list(churchId, member)).json()) as { oldestSeq: number }
    expect(listed.oldestSeq).toBe(101)
  })

  test('keeps the newest page even when all of it expired, so seqs go on', async () => {
    const { churchId, member } = await chatChurch()
    await sendAt(churchId, member, start, 3)
    const now = start + CHAT_RETENTION_MS + DAY
    setSystemTime(new Date(now))
    await runChatRetention(live.env, now)
    expect(pagesOf(churchId)).toEqual(['000000000001.bin'])
    expect(await seqsOf(churchId, member)).toEqual([])
    expect(await (await append(churchId, member)).json()).toMatchObject({ seq: 4 })
  })

  test('deletes an empty page before the newest, so later runs go on past it', async () => {
    const { churchId, member } = await chatChurch()
    await sendAt(churchId, member, start, CHAT_PAGE_MAX_MESSAGES)
    const first = chatPageKey(churchId, 1)
    // A page started after a run listed the log: that run emptied page 1
    // as if it were the newest, so it is an empty page before the newest.
    await sendAt(churchId, member, start, 2)
    const now = start + CHAT_RETENTION_MS + DAY
    setSystemTime(new Date(now))
    const store = createSyncStore(live.env)
    await trimChatLog(store, [first], now)
    expect((await readChatPage(store, first))?.page.messages).toEqual([])

    await runChatRetention(live.env, now)
    expect(pagesOf(churchId)).toEqual(['000000000101.bin'])
    expect((await readChatPage(store, chatPageKey(churchId, 101)))?.page.messages).toEqual([])
  })

  test('leaves younger messages and other churches alone', async () => {
    const old = await chatChurch()
    const fresh = await chatChurch()
    await sendAt(old.churchId, old.member, start, 2)
    await sendAt(fresh.churchId, fresh.member, start + 80 * DAY, 2)
    const now = start + CHAT_RETENTION_MS + DAY
    setSystemTime(new Date(now))
    await runChatRetention(live.env, now)
    expect(await seqsOf(old.churchId, old.member)).toEqual([])
    expect(await seqsOf(fresh.churchId, fresh.member)).toEqual([1, 2])
  })
})

test('a list never answers messages past 90 days, before the job runs too', async () => {
  const { churchId, member } = await chatChurch()
  await sendAt(churchId, member, start, 2)
  await sendAt(churchId, member, start + 10 * DAY, 1)
  setSystemTime(new Date(start + CHAT_RETENTION_MS + DAY))
  expect(await seqsOf(churchId, member)).toEqual([3])
})
