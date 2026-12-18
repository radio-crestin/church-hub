import { expect, test } from 'bun:test'
import { authenticate } from '../src/sync/authenticate'
import { churchPrefix } from '../src/sync/churchPrefix'
import { commitChanges } from '../src/sync/commitChanges'
import { HISTORY_SEGMENTS } from '../src/sync/compact'
import { registerChurch } from '../src/sync/registerChurch'
import { readChurch } from '../src/sync/state/readChurch'
import type { Head } from '../src/sync/types'
import { memoryStore } from './helpers/memoryStore'

/**
 * A compaction keeps the segments its snapshot holds readable (head.json's
 * `history`), so a device behind the snapshot reads only the segments after
 * its seq; it deletes only what neither head.json nor the previous one
 * lists. Run with `bun test` from churchhub-backend/.
 */

async function churchWithWrites(writes: number, compactAfter: number) {
  const store = memoryStore()
  const { churchId, serverToken } = await registerChurch(store, 'Church PC')
  for (let n = 1; n <= writes; n++) {
    const church = await readChurch(store, churchId)
    if (!church) throw new Error('no church')
    const caller = await authenticate(store, church, `Bearer ${serverToken}`)
    await commitChanges(
      store,
      caller,
      [
        {
          type: 'song',
          uuid: `song-${n}`,
          op: 'upsert',
          author: null,
          baseVersion: 0,
          data: { uuid: `song-${n}`, title: `Song ${n}` },
        },
      ],
      compactAfter,
      church
    )
  }
  const church = await readChurch(store, churchId)
  if (!church) throw new Error('no church')
  const prefix = churchPrefix(church.state.id, church.state.pathSecret)
  const stored = await store.bucket.get(`${prefix}/head.json`)
  const head = JSON.parse(
    new TextDecoder().decode(stored?.bytes ?? new ArrayBuffer(0))
  ) as Head
  return { store, prefix, head }
}

test('head.json lists the segments a snapshot holds, and they stay in the bucket', async () => {
  const { store, prefix, head } = await churchWithWrites(5, 2)

  expect(head.seq).toBe(5)
  expect(head.snapshot?.seq).toBe(4)
  expect(head.segments.map((ref) => ref.seq)).toEqual([5])
  expect(head.history?.map((ref) => ref.seq)).toEqual([1, 2, 3, 4])
  for (const ref of [...(head.history ?? []), ...head.segments]) {
    expect(store.bucket.keys()).toContain(`${prefix}/${ref.key}`)
  }
})

test('the history keeps the latest segments, and older ones are deleted', async () => {
  const writes = HISTORY_SEGMENTS + 20
  const { store, prefix, head } = await churchWithWrites(writes, 10)

  const history = head.history?.map((ref) => ref.seq) ?? []
  expect(history).toHaveLength(HISTORY_SEGMENTS)
  expect(history.at(-1)).toBe(writes)
  // Contiguous: a reader at any seq among them reads every write after it.
  expect(history.every((seq, n) => n === 0 || seq === history[n - 1] + 1)).toBe(true)
  const segmentSeqs = store.bucket
    .keys()
    .filter((key) => key.startsWith(`${prefix}/log/`))
    .map((key) => Number(key.match(/\/log\/(\d+)-/)?.[1]))
  expect(Math.min(...segmentSeqs)).toBeGreaterThanOrEqual(history[0])
}, 60_000)

test('a compaction drops the versions of deletes past the tombstones’ retention, and keeps recent ones', async () => {
  const store = memoryStore()
  const { churchId, serverToken } = await registerChurch(store, 'Church PC')
  const now = Math.floor(Date.now() / 1000)
  const changes = [
    { uuid: 'kept', created: 1, deletedAt: undefined },
    { uuid: 'old', created: 2, deletedAt: now - 91 * 24 * 3600 },
    { uuid: 'recent', created: 3, deletedAt: now - 24 * 3600 },
  ]
  for (const op of [
    ...changes.map((change) => [change, 'upsert'] as const),
    ...changes.slice(1).map((change) => [change, 'delete'] as const),
  ]) {
    const church = await readChurch(store, churchId)
    if (!church) throw new Error('no church')
    const caller = await authenticate(store, church, `Bearer ${serverToken}`)
    const [change, kind] = op
    await commitChanges(
      store,
      caller,
      [
        {
          type: 'song',
          uuid: change.uuid,
          op: kind,
          author: null,
          baseVersion: kind === 'upsert' ? 0 : change.created,
          ...(kind === 'upsert'
            ? { data: { uuid: change.uuid, title: change.uuid } }
            : { deletedAt: change.deletedAt }),
        },
      ],
      // The fifth write compacts.
      5,
      church
    )
  }
  const church = await readChurch(store, churchId)
  expect(church?.state.snapshot?.seq).toBe(5)
  expect(church?.state.versions).toEqual({
    'song:kept': 1,
    'song:recent': -5,
  })
})
