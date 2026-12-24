import type { SourceSong } from '@church-hub/song-formats'

import { adoptReplacedSources } from './adoptReplacedSources'
import { applySourcePending } from './applySourcePending'
import { readChangedSongs, saveChangedSongs } from './changedSongsStore'
import { findChangedSongs, type SourceSongFacts } from './findChangedSongs'
import { keptLyricsBySong } from './keptSongsStore'
import { hasLackingSongsFile } from './lackingSongsFile'
import { type LackingSong, saveLackingSongs } from './lackingSongsStore'
import {
  openSourceSongs,
  type SourceSongReader,
  sourceSongBatches,
} from './openSourceSongs'
import { songsToAdd } from './songsToAdd'
import { sourceLyricsHash } from './sourceLyricsHash'
import { sourceSongFacts } from './sourceSongFacts'
import type { SongUpdatesRun, SourceSongChanges, SourceUpdate } from './types'
import {
  backfillAlternateTitles,
  createLibraryMatcher,
  type DiscoveryMatchResult,
  linkSourceSongs,
  prepareLibraryVersionIndex,
} from '../../songs'
import { readSourceChecksum } from '../readSourceChecksum'
import type { SongSource } from '../types'

/** One source's check: what it found, and what it synced. */
export interface SourceCheck {
  update: SourceUpdate
  changes: SourceSongChanges
}

/**
 * Library songs filed under their first line get back the name the source
 * knows them by, matched on the file they came from.
 */
function recoverTitles(songs: SourceSong[]): void {
  backfillAlternateTitles(
    songs.flatMap(({ sourceFilename, parsed }) =>
      sourceFilename && parsed.title
        ? [{ sourceFilename, titles: [parsed.title] }]
        : [],
    ),
  )
}

/** Each song's verdict against the library: by its id here, its lyrics, its file, its title. */
function matchSongs(
  match: ReturnType<typeof createLibraryMatcher>,
  sourceId: string,
  songs: SourceSong[],
): DiscoveryMatchResult[] {
  return match(
    songs.map((song) => ({
      tempId: song.id,
      title: song.parsed.title,
      lyrics: song.parsed.slides.map((slide) => slide.htmlContent).join(' '),
      sourceFilename: song.sourceFilename,
      sourceId,
      sourceSongId: song.id,
      fingerprint: sourceLyricsHash(song),
    })),
  )
}

/** What a source's songs are to the library, found a batch at a time. */
interface SourceVerdicts {
  verdicts: DiscoveryMatchResult[]
  facts: SourceSongFacts[]
}

/**
 * Goes through the source a batch at a time: gives library songs back their
 * source titles, and keeps each song's verdict and facts, never the songs.
 */
async function judgeSourceSongs(
  { id: sourceId, catalogue }: SongSource,
  reader: SourceSongReader,
): Promise<SourceVerdicts> {
  // The server's built index, borrowed before the first comparison.
  await prepareLibraryVersionIndex()
  const match = createLibraryMatcher({ nameIsEnough: !catalogue })
  const kept = keptLyricsBySong(sourceId)
  const verdicts: DiscoveryMatchResult[] = []
  const facts: SourceSongFacts[] = []
  for await (const songs of sourceSongBatches(reader)) {
    recoverTitles(songs)
    const batch = matchSongs(match, sourceId, songs)
    const byId = new Map(batch.map((v) => [v.tempId, v]))
    for (const song of songs) {
      facts.push(sourceSongFacts(song, byId.get(song.id), kept))
    }
    verdicts.push(...batch)
  }
  return { verdicts, facts }
}

/**
 * The songs the library lacks, read again in full, a batch at a time, each
 * with its verdict and similar versions.
 */
async function* lackingSongBatches(
  reader: SourceSongReader,
  verdicts: DiscoveryMatchResult[],
): AsyncGenerator<LackingSong[]> {
  const lacking = new Map(
    verdicts.flatMap(({ tempId, verdict, similar }) =>
      verdict === 'new' || verdict === 'similar'
        ? [[tempId, { verdict, similar }] as const]
        : [],
    ),
  )
  for await (const songs of sourceSongBatches(reader, [...lacking.keys()])) {
    yield songs.flatMap((song) => {
      const found = lacking.get(song.id)
      return found ? [{ ...song, ...found }] : []
    })
  }
}

/** What a check found and kept for later (see lackingSongsStore, changedSongsStore). */
interface FoundUpdates {
  newCount: number
  similarCount: number
  changedCount: number
  /** Of the changed songs, those edited here too: they always wait for the user. */
  editedCount: number
}

/**
 * Reads the source, links its songs to the library's and keeps the songs
 * the library lacks and the songs it changed; returns how many. The songs
 * read are let go before anything is synced.
 */
async function findSourceUpdates(source: SongSource): Promise<FoundUpdates> {
  const reader = await openSourceSongs(source)
  const { verdicts, facts } = await judgeSourceSongs(source, reader)
  const found = findChangedSongs(source.id, facts, verdicts)
  linkSourceSongs(source.id, found.links)
  const lackingCount = await saveLackingSongs(
    source.id,
    lackingSongBatches(reader, verdicts),
  )
  const changedSongs = new Map(
    (await reader.read(found.changed.map((c) => c.sourceSongId))).map(
      (song) => [song.id, song],
    ),
  )
  const changed = found.changed.flatMap(({ songId, sourceSongId, edited }) => {
    const song = changedSongs.get(sourceSongId)
    return song ? [{ songId, song, edited }] : []
  })
  saveChangedSongs(source.id, changed)
  const newCount = songsToAdd(source).length
  return {
    newCount,
    similarCount: lackingCount - newCount,
    changedCount: changed.length,
    editedCount: changed.filter((song) => song.edited).length,
  }
}

const nothingSynced = (source: SongSource): SourceSongChanges => ({
  sourceId: source.id,
  name: source.name,
  added: { count: 0, songs: [] },
  updated: { count: 0, songs: [] },
})

/**
 * Checks one source for songs the library lacks and songs it changed, and
 * keeps them for the user's approval or, when syncing without approval,
 * syncs them (see applySourcePending).
 * Cheap when nothing changed: a checksum equal to the last check's skips
 * the download, and only syncs what an earlier check left waiting.
 */
export async function checkSourceForUpdates(
  source: SongSource,
  previous: SourceUpdate | undefined,
  run: SongUpdatesRun,
): Promise<SourceCheck> {
  adoptReplacedSources(source)
  const checksum = await readSourceChecksum(source.id)
  const now = Date.now()
  const unchanged =
    checksum !== '' &&
    checksum === previous?.checksum &&
    hasLackingSongsFile(source.id)
  if (!run.force && unchanged) {
    const waiting =
      previous.newCount > 0 ||
      readChangedSongs(source.id).some((song) => !song.edited)
    if (!run.autoUpdate || !waiting) {
      return {
        update: { ...previous, name: source.name, checkedAt: now },
        changes: nothingSynced(source),
      }
    }
    const changes = applySourcePending(source)
    return {
      update: {
        ...previous,
        name: source.name,
        newCount: 0,
        changedCount: readChangedSongs(source.id).length,
        imported: changes.added.count,
        updated: changes.updated.count,
        checkedAt: now,
      },
      changes,
    }
  }

  const found = await findSourceUpdates(source)
  // What the source's reading left (about 200 MB for 26,000 songs) is let go
  // before syncing adds to it: on its own the collector kept it all, and a
  // first start's sync went 300 MB over.
  Bun.gc(true)
  const changes = run.autoUpdate
    ? applySourcePending(source)
    : nothingSynced(source)
  return {
    update: {
      sourceId: source.id,
      name: source.name,
      checksum,
      newCount: run.autoUpdate ? 0 : found.newCount,
      similarCount: found.similarCount,
      changedCount: run.autoUpdate ? found.editedCount : found.changedCount,
      imported: changes.added.count,
      updated: changes.updated.count,
      checkedAt: now,
    },
    changes,
  }
}
