import { describe, expect, test } from 'bun:test'
import { memoryStore } from './helpers/memoryStore'
import { deleteMediaItem } from '../src/sync/media/deleteMediaItem'
import { mediaIndexKey, mediaKey } from '../src/sync/media/mediaIndex'
import { parseMediaItems } from '../src/sync/media/parseMediaItems'
import { publishMedia } from '../src/sync/media/publishMedia'
import type { ChurchState } from '../src/sync/state/ChurchState'

/**
 * A church PC from before uploads were kept in the bucket publishes what
 * its synced data references: missing files get uploads, stored ones are
 * listed, and nothing else in the church's media is touched. Run with
 * `bun test` from churchhub-backend/.
 */
const state = { id: 'c1', pathSecret: 's3cr3t' } as ChurchState
const prefix = 'churches/c1-s3cr3t'
const hash = (n: number) => String(n).repeat(64).slice(0, 64)
const limits = { maxBytes: 100, maxFileBytes: 60 }
const image = (id: string, n: number, size: number) => ({
  id,
  hash: hash(n),
  size,
  type: 'image/jpeg',
})

async function index(store: ReturnType<typeof memoryStore>) {
  const object = await store.bucket.get(mediaIndexKey(prefix))
  return object ? JSON.parse(new TextDecoder().decode(object.bytes)) : null
}

const store1 = (store: ReturnType<typeof memoryStore>, n: number, size = 10) =>
  store.bucket.put(mediaKey(prefix, hash(n)), new Uint8Array(size), {
    contentType: 'image/jpeg',
    cacheControl: 'immutable',
  })

describe('publishMedia', () => {
  test('uploads what is missing, then lists it; one object per content', async () => {
    const store = memoryStore()
    const items = [image('a.jpg', 1, 10), image('b.jpg', 1, 10)]
    const first = await publishMedia(store, state, items, limits)
    expect(first.uploads.map((u) => u.hash)).toEqual([hash(1)])
    expect(first.uploads[0].headers['Content-Disposition']).toBe('attachment')
    expect(first.available).toBe(0)

    await store1(store, 1)
    const second = await publishMedia(store, state, items, limits)
    expect(second.uploads).toEqual([])
    expect(Object.keys((await index(store)).media)).toEqual(['a.jpg', 'b.jpg'])
  })

  test('skips files over the limits, counting what the church keeps already', async () => {
    const store = memoryStore()
    await store1(store, 7, 30)
    await publishMedia(store, state, [image('kept.jpg', 7, 30)], limits)
    const result = await publishMedia(
      store,
      state,
      [image('big.jpg', 1, 61), image('a.jpg', 2, 40), image('b.jpg', 3, 31)],
      limits
    )
    expect(result.skipped).toEqual([
      { id: 'big.jpg', reason: 'file_too_large' },
      { id: 'b.jpg', reason: 'church_limit' },
    ])
    expect(result.uploads.map((u) => u.hash)).toEqual([hash(2)])
  })

  test('a pending hash asked again with another size gets no upload, nor rides on its charge', async () => {
    const store = memoryStore()
    await publishMedia(store, state, [image('a.jpg', 1, 10)], limits)
    const larger = await publishMedia(store, state, [image('a.jpg', 1, 60)], limits)
    expect(larger.uploads).toEqual([])
    expect((await index(store)).pending[hash(1)].size).toBe(10)
  })

  test('within one batch, a hash repeated with another size or type is left out', async () => {
    const store = memoryStore()
    const result = await publishMedia(
      store,
      state,
      [
        image('a.jpg', 1, 10),
        image('b.jpg', 1, 60),
        { ...image('c.png', 1, 10), type: 'image/png' },
        image('d.jpg', 1, 10),
      ],
      limits
    )
    expect(result.uploads.map((u) => u.hash)).toEqual([hash(1)])
    expect((await index(store)).pending[hash(1)]).toMatchObject({ size: 10, type: 'image/jpeg' })

    await store1(store, 1)
    await publishMedia(store, state, [image('a.jpg', 1, 10), image('b.jpg', 1, 60), image('d.jpg', 1, 10)], limits)
    expect(Object.keys((await index(store)).media)).toEqual(['a.jpg', 'd.jpg'])
  })

  test('never deletes nor drops what it does not send, nor lists a deleted id again', async () => {
    const store = memoryStore()
    await store1(store, 9)
    await store1(store, 8)
    await publishMedia(store, state, [image('other.jpg', 9, 10), image('gone.jpg', 8, 10)], limits)
    await deleteMediaItem(store, state, 'gone.jpg')

    await publishMedia(store, state, [image('gone.jpg', 8, 10)], limits)
    expect(await store.bucket.get(mediaKey(prefix, hash(9)))).not.toBeNull()
    const listed = await index(store)
    expect(Object.keys(listed.media)).toEqual(['other.jpg'])
    expect(Object.keys(listed.deleted)).toEqual(['gone.jpg'])
  })

  test('refuses an invalid item', () => {
    expect(() => parseMediaItems({ items: [{ id: '../x', hash: hash(1), size: 1, type: 'image/jpeg' }] })).toThrow()
    expect(() => parseMediaItems({ items: [{ id: 'a.svg', hash: hash(1), size: 1, type: 'image/svg+xml' }] })).toThrow()
  })
})
