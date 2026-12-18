import type { SourceSong } from '@church-hub/song-formats'

import type { SourceSongFacts } from './findChangedSongs'
import { lyricsKey } from './keptSongsStore'
import { sourceLyricsHash } from './sourceLyricsHash'
import type { DiscoveryMatchResult } from '../../songs'

/**
 * What a check needs of a source song once its batch is gone: its lyrics
 * key only when its library song is one the user kept over the source's.
 */
export function sourceSongFacts(
  song: SourceSong,
  verdict: DiscoveryMatchResult | undefined,
  kept: Map<number, string>,
): SourceSongFacts {
  const songId = verdict?.exactSongId
  return {
    id: song.id,
    title: song.parsed.title,
    fingerprint: sourceLyricsHash(song),
    lyricsKey: songId != null && kept.has(songId) ? lyricsKey(song) : null,
  }
}
