import { afterEach, expect, spyOn, test } from 'bun:test'
import { authenticate } from '../src/sync/authenticate'
import { commitChanges } from '../src/sync/commitChanges'
import { registerChurch } from '../src/sync/registerChurch'
import { readChurch } from '../src/sync/state/readChurch'
import { memoryStore } from './helpers/memoryStore'

/**
 * A write is committed before its church is compacted, so a compaction that
 * fails must not turn the write's answer into an error: the client would
 * send it again. Run with `bun test` from churchhub-backend/.
 */

afterEach(() => {
  ;(console.error as unknown as { mockRestore?: () => void }).mockRestore?.()
})

test('answers a committed write when its compaction fails, and logs no church path', async () => {
  const store = memoryStore()
  const { churchId, serverToken } = await registerChurch(store, 'Church PC')
  const church = await readChurch(store, churchId)
  const caller = await authenticate(store, church, `Bearer ${serverToken}`)
  const get = store.bucket.get.bind(store.bucket)
  store.bucket.get = async (key) => {
    if (key.includes('/log/')) throw new Error(`Sync object missing: ${key}`)
    return get(key)
  }
  const logged = spyOn(console, 'error').mockImplementation(() => {})

  const result = await commitChanges(
    store,
    caller,
    [{ type: 'song', uuid: 'song-1', op: 'upsert', author: null, baseVersion: 0, data: { uuid: 'song-1' } }],
    1,
    church as NonNullable<typeof church>
  )

  expect(result.seq).toBe(1)
  expect(result.state.snapshot).toBeNull()
  expect(logged).toHaveBeenCalledTimes(1)
  const message = logged.mock.calls[0].join(' ')
  expect(message).toContain('compaction failed')
  expect(message).toContain('churches/<redacted>')
  expect(message).not.toContain(churchId)
})
