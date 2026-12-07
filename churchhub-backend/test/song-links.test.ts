import { expect, test } from 'bun:test'
import { publicSharedSong } from '../src/songLinks/publicSharedSong'
import { readSharedSong } from '../src/songLinks/readSharedSong'
import { shareSong } from '../src/songLinks/shareSong'
import { legacySongLinkId } from '../src/songLinks/songLinkId'
import { songLinkKey } from '../src/songLinks/songLinkKey'
import { unshareSong } from '../src/songLinks/unshareSong'
import { memoryStore } from './helpers/memoryStore'

/**
 * A song shared by a link: each share gets a random link id that names
 * neither the church nor the song, sharing again keeps it, and a stopped
 * link never opens again, not even when the song is shared anew. Links
 * made before keep working. Run with `bun test` from churchhub-backend/.
 */

const CHURCH = 'AAAAAAAAAAAAAAAA'
const song = (title = 'Glory') => ({
  title,
  author: null,
  copyright: null,
  keyLine: null,
  slides: [{ label: 'V1', lines: [[{ word: 'Glory' }]] }],
})

const opens = async (store: ReturnType<typeof memoryStore>, linkId: string) =>
  readSharedSong(store, linkId).then(
    (shared) => shared.title,
    () => null
  )

test('a share gets a random link, kept while the song stays shared', async () => {
  const store = memoryStore()
  const first = await shareSong(store, CHURCH, 'song-1', song())
  expect(first).toMatch(/^[0-9a-f]{32}$/)
  expect(first).not.toBe(await legacySongLinkId(CHURCH, 'song-1', store.secret))
  expect(await shareSong(store, CHURCH, 'song-1', song('Glory, again'))).toBe(first)
  expect(await opens(store, first)).toBe('Glory, again')
  // Another song of the same church: another, unrelated link.
  expect(await shareSong(store, CHURCH, 'song-2', song())).not.toBe(first)
})

test('a stopped link never opens again, even when the song is shared anew', async () => {
  const store = memoryStore()
  const first = await shareSong(store, CHURCH, 'song-1', song())
  await unshareSong(store, CHURCH, 'song-1')
  expect(await opens(store, first)).toBeNull()

  const second = await shareSong(store, CHURCH, 'song-1', song())
  expect(second).not.toBe(first)
  expect(await opens(store, first)).toBeNull()
  expect(await opens(store, second)).toBe('Glory')
})

test('a link made before links were random keeps working until stopped', async () => {
  const store = memoryStore()
  const legacy = await legacySongLinkId(CHURCH, 'old-song', store.secret)
  await store.states.put(
    songLinkKey(legacy),
    new TextEncoder().encode(
      JSON.stringify({ format: 'church-hub-shared-song', version: 1, churchId: CHURCH, songUuid: 'old-song', ...song('Old'), sharedAt: 1 })
    ),
    { contentType: 'application/json', cacheControl: 'no-store' }
  )
  expect(await shareSong(store, CHURCH, 'old-song', song('Old, updated'))).toBe(legacy)
  expect(await opens(store, legacy)).toBe('Old, updated')

  await unshareSong(store, CHURCH, 'old-song')
  expect(await opens(store, legacy)).toBeNull()
  expect(await shareSong(store, CHURCH, 'old-song', song())).not.toBe(legacy)
})

test('the public page gets the song without the church id, and a match only the church can check', async () => {
  const store = memoryStore()
  const linkId = await shareSong(store, CHURCH, 'song-1', song())
  const page = await publicSharedSong(await readSharedSong(store, linkId), linkId)
  expect(JSON.stringify(page)).not.toContain(CHURCH)
  expect(page.songUuid).toBe('song-1')
  const digest = new Uint8Array(
    await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(`song-link-church:${CHURCH}:${linkId}`)
    )
  )
  expect(page.churchMatch).toBe(Buffer.from(digest).toString('hex'))
})
