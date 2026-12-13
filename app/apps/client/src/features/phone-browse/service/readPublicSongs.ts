import type { LibraryShardSong } from '@church-hub/song-formats'

import {
  fetchLibrarySongs,
  fetchManifest,
} from '~/features/public-app/service/publicLibrary'
import { PUBLIC_LIBRARY } from './publicLibrarySource'

/** Every song of the public library, by title; null while none are uploaded. Throws offline. */
export async function readPublicSongs(): Promise<LibraryShardSong[] | null> {
  const { manifestUrl } = PUBLIC_LIBRARY
  const manifest = await fetchManifest(manifestUrl)
  if (!manifest?.songs.length) return null
  const songs = await fetchLibrarySongs(
    manifestUrl,
    manifest,
    manifest.songs.map((song) => song.id),
  )
  return songs.sort((a, b) => a.title.localeCompare(b.title))
}
