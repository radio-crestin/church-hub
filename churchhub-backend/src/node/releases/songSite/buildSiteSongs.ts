import { createHash } from 'node:crypto'
import { BUILT_IN_SONG_SOURCE_CONFIGS } from '@church-hub/built-in-song-sources'
import { releaseFilePath } from '../../../releases/releaseFilePath'
import type { StoredFile } from '../../../releases/types'
import type { ReleaseSettings } from '../releaseSettings'
import type { ReleaseStore } from '../releaseStore'
import { buildSongShards } from './buildSongShards'
import { isSiteSongFile, SITE_SOURCE_ID } from './isSiteSongFile'
import { readSiteSongs } from './readSiteSongs'
import { siteSongToLibrarySong } from './siteSongToLibrarySong'

/**
 * Rebuilds cantaricrestine.ro's songs as a song source of the hub's
 * (docs/managed-song-sources.md): every song of the site, in files of about
 * 500 and an index of them. The index is recorded last, once every file it
 * names is stored. Throws, and leaves what is there, when the site's answer
 * is not whole.
 */
export async function buildSiteSongs(
  { songSite }: ReleaseSettings,
  store: ReleaseStore
): Promise<void> {
  const source = BUILT_IN_SONG_SOURCE_CONFIGS.find(({ id }) => id === SITE_SOURCE_ID)
  if (!source) throw new Error(`no song source ${SITE_SOURCE_ID}`)
  const siteSongs = await readSiteSongs(songSite.api)
  if (siteSongs.length < songSite.minSongs) {
    throw new Error(`the site gave ${siteSongs.length} songs, fewer than ${songSite.minSongs}`)
  }
  const songs = siteSongs.flatMap((song) => siteSongToLibrarySong(song) ?? [])

  const there = new Set(await store.list())
  const files: Record<string, StoredFile> = {}
  let added = 0
  const save = async (name: string, bytes: Uint8Array) => {
    const sha256 = createHash('sha256').update(bytes).digest('hex')
    files[name] = { sha256, size: bytes.byteLength, storedAs: name }
    const path = releaseFilePath(files[name])
    if (!there.has(path)) {
      await store.save(files[name], onlyChunk(bytes))
      added++
    }
    // From `song-sources/`, where the index is.
    return `../files/${path}`
  }
  const index = await buildSongShards(source, songs, save)
  await save(`${SITE_SOURCE_ID}.json`, new TextEncoder().encode(JSON.stringify(index)))

  await store.update((state) => {
    const others = Object.entries(state.songs).filter(([name]) => !isSiteSongFile(name))
    return {
      ...state,
      songs: { ...Object.fromEntries(others), ...files },
      songSiteBuiltAt: Date.now(),
    }
  })
  console.log(
    `[releases] cantaricrestine.ro: ${songs.length} songs of the site's ${siteSongs.length}, ${added} of ${Object.keys(files).length} files changed`
  )
}

async function* onlyChunk(bytes: Uint8Array) {
  yield bytes
}
