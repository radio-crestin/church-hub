import { describe, expect, test } from 'bun:test'
import { LIVE_MAX_STREAMS_PER_DEVICE } from '../src/live/constants'
import { decodeLiveMessage } from '../src/live/decodeLiveMessage'
import { revokeDevice } from '../src/sync/revokeDevice'
import { readCachedChurch } from '../src/sync/state/churchCache'
import { createSyncStore } from '../src/sync/state/createSyncStore'
import {
  BLANK_STATE,
  call,
  church,
  follow,
  live,
  put,
  send,
  STATE_BUCKET,
  useLiveHarness,
} from './support/liveHarness'

/**
 * The live streams and states the backend takes (T-3044): a few streams
 * per device, writers named only by their own streams, the caller checked
 * again while a stream is open, and a state the screens can draw. Run with
 * `bun test` from churchhub-backend/.
 */
useLiveHarness()

/** Whether the stream ends before `ms`. */
async function ends(stream: Awaited<ReturnType<typeof follow>>, ms: number): Promise<boolean> {
  const ended = (async () => {
    try {
      while (true) await stream.next()
    } catch {
      return true
    }
  })()
  return Promise.race([ended, new Promise<boolean>((resolve) => setTimeout(() => resolve(false), ms))])
}

/** The device behind a token: the writer of a state it publishes. */
const deviceIdOf = async (churchId: string, token: string) => {
  expect((await put(churchId, token, {})).status).toBe(200)
  const { writer } = (await (await call(`/live/churches/${churchId}`, {}, token)).json()) as {
    writer: { deviceId: string }
  }
  return writer.deviceId
}

describe('streams per device', () => {
  test('a device’s newest stream closes its oldest past the cap; other devices keep theirs', async () => {
    const { churchId, operator, viewer } = await church()
    const others = await follow(churchId, viewer)
    await others.next()
    const own = []
    for (let i = 0; i < LIVE_MAX_STREAMS_PER_DEVICE; i++) {
      const stream = await follow(churchId, operator)
      await stream.next()
      own.push(stream)
    }
    const newest = await follow(churchId, operator)
    await newest.next()

    expect(await ends(own[0]!, 500)).toBe(true)
    await put(churchId, operator, { slide: 1 })
    for (const stream of [...own.slice(1), newest, others]) {
      expect((await stream.next()).event).toBe('state')
      await stream.cancel()
    }
  })

  test('a writer is named by its own stream only', async () => {
    const { churchId, operator, viewer } = await church()
    const viewers = await follow(churchId, viewer)
    const { peerId: viewersPeer } = (await viewers.next()).data as { peerId: string }
    const operators = await follow(churchId, operator)
    const { peerId: ownPeer } = (await operators.next()).data as { peerId: string }

    await put(churchId, operator, { slide: 1 }, { peerId: viewersPeer })
    expect((await viewers.next()).data.writer).toMatchObject({ peerId: null })
    await put(churchId, operator, { slide: 2 }, { peerId: ownPeer })
    expect((await viewers.next()).data.writer).toMatchObject({ peerId: ownPeer })
    await viewers.cancel()
    await operators.cancel()
  })
})

describe('an open stream', () => {
  test(
    'ends once its device is revoked',
    async () => {
      const { churchId, pc, operator, viewer } = await church()
      const operatorId = await deviceIdOf(churchId, operator)
      const revoked = await follow(churchId, operator)
      await revoked.next()
      const kept = await follow(churchId, viewer)
      await kept.next()

      await revokeDevice(createSyncStore(live.env), churchId, operatorId)
      // Rechecked as the revoke writes the state, not on the next minute.
      expect(await ends(revoked, 2_000)).toBe(true)
      await put(churchId, pc, { slide: 1 })
      expect((await kept.next()).event).toBe('state')
      await kept.cancel()
    },
    5_000
  )

  test('each message is decoded once for every stream', () => {
    const raw = JSON.stringify({ type: 'lease', lease: null })
    const first = decodeLiveMessage(raw)
    expect(decodeLiveMessage(raw)).toBe(first)
    expect(first.data).toBe('{"lease":null}')
  })
})

describe('the state taken', () => {
  const song = {
    type: 'song',
    data: {
      songId: 0,
      title: 'Amazing grace',
      currentSlideIndex: 0,
      slides: [{ id: -1, content: 'Amazing grace, how sweet', sortOrder: 0, chords: null }],
    },
  }

  test('a state the screens can draw is taken, with fields beyond the known ones', async () => {
    const { churchId, operator } = await church()
    const response = await put(churchId, operator, {
      isPresenting: true,
      temporaryContent: song,
      slideHighlights: [{ id: 'h1', start: 0, end: 5, highlight: '#ffff00' }],
      refs: { songUuid: 'song-uuid' },
      later: { anything: true },
    })
    expect(response.status).toBe(200)
  })

  test('a state the screens can’t draw: 400 invalid_request, and nobody hears of it', async () => {
    const { churchId, operator, viewer } = await church()
    const follower = await follow(churchId, viewer)
    await follower.next()
    const broken = [
      { v: 2 },
      { isPresenting: 'yes' },
      { slideHighlights: [{ id: 42, start: 0, end: 1 }] },
      { slideHighlights: 'none' },
      { temporaryContent: { ...song, data: { ...song.data, slides: null } } },
      { temporaryContent: { ...song, data: { ...song.data, slides: [{ content: 7, sortOrder: 0 }] } } },
      { temporaryContent: { type: 'toString', data: {} } },
      { temporaryContent: { type: 'bible_passage', data: { currentVerseIndex: 0, verses: {} } } },
      { currentSongSlide: { songUuid: 1, sortOrder: 0 } },
      { refs: null },
    ]
    for (const fields of broken) {
      const response = await send(`/live/churches/${churchId}`, 'PUT', operator, {
        id: 'broken-state-1',
        state: { ...BLANK_STATE, ...fields },
      })
      expect({ fields, status: response.status }).toEqual({ fields, status: 400 })
    }
    await put(churchId, operator, { slide: 1 })
    expect((await follower.next()).data).toMatchObject({ seq: 1, state: { slide: 1 } })
    await follower.cancel()
  })
})

test('an unknown church is not kept in the church cache', async () => {
  const store = createSyncStore(live.env)
  const reads = () => live.s3.requests.filter((line) => line.startsWith(`GET /${STATE_BUCKET}/sync-state/`)).length
  const before = reads()
  expect(await readCachedChurch(store, 'no-such-church')).toBeNull()
  expect(await readCachedChurch(store, 'no-such-church')).toBeNull()
  expect(reads()).toBe(before + 2)
})
