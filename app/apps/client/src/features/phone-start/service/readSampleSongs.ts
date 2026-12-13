import type { LibraryShardSong } from '@church-hub/song-formats'

import {
  fetchLibrarySongs,
  fetchManifest,
} from '~/features/public-app/service/publicLibrary'
import { HUB_URL } from '../../../../../server/src/service/backend/hubUrl'

/**
 * The phone app's sample songs: a small library an admin picks and
 * uploads to the hub's public bucket by hand (docs/mobile-apps.md). The
 * app ships no lyrics.
 */
export const SAMPLE_LIBRARY_URL = `${HUB_URL}/cdn/libraries/church-hub-samples/manifest.json`

/** The sample songs, by title; null while none are uploaded. Throws offline. */
export async function readSampleSongs(): Promise<LibraryShardSong[] | null> {
  const manifest = await fetchManifest(SAMPLE_LIBRARY_URL)
  if (!manifest?.songs.length) return null
  const songs = await fetchLibrarySongs(
    SAMPLE_LIBRARY_URL,
    manifest,
    manifest.songs.map((song) => song.id),
  )
  return songs.sort((a, b) => a.title.localeCompare(b.title))
}
