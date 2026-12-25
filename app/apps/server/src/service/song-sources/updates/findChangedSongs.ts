import type { SourceSong } from '@church-hub/song-formats'

import { keptLyricsBySong } from './keptSongsStore'
import {
  isUntouched,
  readSongSourceState,
  type SongSourceState,
} from './readSongSourceState'
import type { DiscoveryMatchResult, SourceLink } from '../../songs'
import { foldSearchText } from '../../text-search/foldSearchText'

/**
 * What a check keeps of each source song while it goes through the source
 * a batch at a time (see openSourceSongs): never the song itself.
 */
export interface SourceSongFacts {
  id: string
  title: string
  /** sourceLyricsHash */
  fingerprint: string | null
  /** lyricsKey, only for a song whose library song the user kept as theirs */
  lyricsKey: string | null
}

/** A source song found changed: the library song, and whether it was edited here. */
export interface ChangedSongFact {
  songId: number
  sourceSongId: string
  edited: boolean
}

/** A library song and the source's newer version of it. */
export interface ChangedSong {
  songId: number
  song: SourceSong
  /** The part of the source it came in (see readSourceParts). */
  part?: string
  /**
   * Changed here since the source gave it (by hand, or its lyrics no longer
   * the source's): never updated on its own, only offered as a new version.
   */
  edited: boolean
}

/** What a check found about the library songs a source already has. */
export interface SourceMatches {
  changed: ChangedSongFact[]
  /** Songs with the source's lyrics not yet linked to it. */
  links: SourceLink[]
}

/** The verdicts that name the library song a source song is. */
const SAME_SONG = new Set(['exact-source', 'exact-lyrics', 'exact-filename'])

/**
 * Each source song and the library song it is. A library song several
 * source songs claim is left out: updating it from each in turn would
 * never settle.
 */
function sameSongMatches(
  verdicts: DiscoveryMatchResult[],
): Map<string, number> {
  const same = verdicts.filter(
    (v) => SAME_SONG.has(v.verdict) && v.exactSongId != null,
  )
  const claims = new Map<number, number>()
  for (const v of same) {
    const id = v.exactSongId as number
    claims.set(id, (claims.get(id) ?? 0) + 1)
  }
  return new Map(
    same
      .filter((v) => claims.get(v.exactSongId as number) === 1)
      .map((v) => [v.tempId, v.exactSongId as number]),
  )
}

/**
 * An update lands only on the song it came from: one this source added or
 * was linked to, or (before source links) one from the same file under the
 * same title (its letters aside: the library's has comma-below letters and
 * diacritics its lyrics gave it, fixSongLetters), never another source's song.
 */
function cameFrom(
  sourceId: string,
  known: SongSourceState,
  title: string,
  verdict: string,
): boolean {
  if (known.source_id) return known.source_id === sourceId
  return (
    verdict === 'exact-filename' &&
    foldSearchText(known.title) === foldSearchText(title)
  )
}

/**
 * The library songs a source has, and which of them it changed since:
 * an untouched one (isUntouched) follows the source, an edited one is
 * offered as a new version with its lyrics diff, never replaced on its own.
 * A version the user turned down (kept their own over it) is not offered
 * again. A library song with the source's lyrics and no source yet is
 * linked to it, so it follows the source from now on.
 */
export function findChangedSongs(
  sourceId: string,
  songs: SourceSongFacts[],
  verdicts: DiscoveryMatchResult[],
): SourceMatches {
  const same = sameSongMatches(verdicts)
  if (same.size === 0) return { changed: [], links: [] }
  const verdictOf = new Map(verdicts.map((v) => [v.tempId, v.verdict]))
  const library = readSongSourceState([...new Set(same.values())])
  const kept = keptLyricsBySong(sourceId)
  const changed: ChangedSongFact[] = []
  const links: SourceLink[] = []
  for (const song of songs) {
    const id = same.get(song.id)
    const known = id == null ? undefined : library.get(id)
    if (!known) continue
    if (song.fingerprint === known.content_hash) {
      if (!known.source_id && !known.last_manual_edit) {
        links.push({ songId: known.id, sourceSongId: song.id })
      }
      continue
    }
    if (!cameFrom(sourceId, known, song.title, verdictOf.get(song.id) ?? ''))
      continue
    if (song.lyricsKey !== null && kept.get(known.id) === song.lyricsKey)
      continue
    changed.push({
      songId: known.id,
      sourceSongId: song.id,
      edited: !isUntouched(known),
    })
  }
  return { changed, links }
}
