import type { SourceSong } from '@church-hub/song-formats'

import { adoptReplacedSources } from './adoptReplacedSources'
import {
  applySourcePending,
  SONGS_PER_WRITE,
  type SyncedSongs,
} from './applySourcePending'
import { readChangedSongs, saveChangedSongsOfPart } from './changedSongsStore'
import { countWaitingSongs } from './countWaitingSongs'
import { findChangedSongs, type SourceSongFacts } from './findChangedSongs'
import { keptLyricsBySong } from './keptSongsStore'
import {
  dropOtherParts,
  type KnownSimilar,
  knownSimilarOfPart,
  type LackingSong,
  markPartChecked,
  newSongsOfPart,
  readCheckedParts,
  saveLackingSongs,
} from './lackingSongsStore'
import { sourceSongBatches } from './openSourceSongs'
import { readSourceParts, type SourcePart } from './readSourceParts'
import { songsToAdd } from './songsToAdd'
import { sourceLyricsHash } from './sourceLyricsHash'
import { sourceSongFacts } from './sourceSongFacts'
import { getAutoUpdateSongs, getOffSourceIds } from './sourceUpdatesStore'
import type { SongUpdatesHooks, SourceUpdate } from './types'
import { mayRun } from '../../automations/gate/mayRun'
import {
  backfillAlternateTitles,
  createExactMatcher,
  type DiscoveryMatchResult,
  deletedSourceSongs,
  type ExactMatcher,
  linkSourceSongs,
} from '../../songs'
import type { SongSource } from '../types'

/** One source's check: what it found and synced, as far as it got. */
export interface SourceCheck {
  update: SourceUpdate
  synced: SyncedSongs
  /** What stopped it half-way, when something did: the next one goes on from there. */
  stoppedBy?: unknown
}

/**
 * Library songs filed under their first line get back the name the source
 * knows them by, matched on the file they came from.
 */
async function recoverTitles(
  songs: SourceSong[],
  write: SongUpdatesHooks['write'],
): Promise<void> {
  const entries = songs.flatMap(({ sourceFilename, parsed }) =>
    sourceFilename && parsed.title
      ? [{ sourceFilename, titles: [parsed.title] }]
      : [],
  )
  if (entries.length > 0) await write(() => backfillAlternateTitles(entries))
}

/** Each song's verdict against the library: it has it, a version of it, or neither. */
async function matchSongs(
  songs: SourceSong[],
  sourceId: string,
  { matcher, known, matchVersions }: Comparison,
): Promise<Map<string, DiscoveryMatchResult>> {
  const candidates = songs.map((song) => ({
    tempId: song.id,
    title: song.parsed.title,
    lyrics: song.parsed.slides.map((slide) => slide.htmlContent).join(' '),
    sourceFilename: song.sourceFilename,
    sourceId,
    sourceSongId: song.id,
    fingerprint: sourceLyricsHash(song),
  }))
  const verdicts = matcher.match(candidates)
  const unknown = candidates.filter(({ tempId, title, fingerprint }) => {
    if (verdicts.has(tempId)) return false
    const last = known.get(tempId)
    if (last?.title !== title || last.fingerprint !== fingerprint) return true
    const { similar } = last
    verdicts.set(tempId, {
      tempId,
      verdict: 'similar',
      exactSongId: null,
      similar,
    })
    return false
  })
  if (unknown.length === 0) return verdicts
  for (const result of await matchVersions(unknown)) {
    verdicts.set(result.tempId, result)
  }
  return verdicts
}

/** Library songs linked to their source at a time: a short write. */
const LINKS_PER_WRITE = 500

/** What a part is compared with. */
interface Comparison extends SongUpdatesHooks {
  matcher: ExactMatcher
  /** The part's songs the last check found similar: unchanged, they still are. */
  known: Map<string, KnownSimilar>
}

/**
 * Compares one part of a source with the library, a batch of songs at a
 * time: gives library songs back their source titles, links those that are
 * the source's, and keeps the songs the library lacks and those the source
 * changed. The songs read are let go batch by batch. Returns how many songs
 * the part has.
 */
async function comparePart(
  source: SongSource,
  part: SourcePart,
  comparison: Comparison,
): Promise<number> {
  comparison.expectLong()
  const reader = await part.open()
  const kept = keptLyricsBySong(source.id)
  const verdicts: DiscoveryMatchResult[] = []
  const facts: SourceSongFacts[] = []

  async function* lackingSongs(): AsyncGenerator<LackingSong[]> {
    for await (const songs of sourceSongBatches(reader, comparison.rest)) {
      await recoverTitles(songs, comparison.write)
      const byId = await matchSongs(songs, source.id, comparison)
      const batch = [...byId.values()]
      verdicts.push(...batch)
      facts.push(
        ...songs.map((song) => sourceSongFacts(song, byId.get(song.id), kept)),
      )
      const deleted = deletedSourceSongs(
        source.id,
        batch.filter((v) => v.verdict === 'new').map((v) => v.tempId),
      )
      yield songs.flatMap((song) => {
        const found = byId.get(song.id)
        if (found?.verdict !== 'new' && found?.verdict !== 'similar') return []
        const verdict = deleted.has(song.id) ? 'similar' : found.verdict
        return [{ ...song, verdict, similar: found.similar }]
      })
    }
  }
  await saveLackingSongs(source.id, part, lackingSongs())

  const found = findChangedSongs(source.id, facts, verdicts)
  for (let i = 0; i < found.links.length; i += LINKS_PER_WRITE) {
    const links = found.links.slice(i, i + LINKS_PER_WRITE)
    await comparison.write(() => linkSourceSongs(source.id, links))
  }
  const songs = new Map(
    (await reader.read(found.changed.map((c) => c.sourceSongId))).map(
      (song) => [song.id, song],
    ),
  )
  const changed = found.changed.flatMap(({ songId, sourceSongId, edited }) => {
    const song = songs.get(sourceSongId)
    return song ? [{ songId, song, edited }] : []
  })
  saveChangedSongsOfPart(source.id, part.name, changed)
  // Last: a check stopped before this compares the part again.
  markPartChecked(source.id, part)
  return reader.ids.length
}

/**
 * Whether a source's songs are synced without approval: not when the church
 * turned it off. Asked part after part: it may be turned off meanwhile.
 */
const syncsOnItsOwn = (source: SongSource) =>
  getAutoUpdateSongs() &&
  mayRun('background', 'songUpdates') &&
  !getOffSourceIds().includes(source.id)

/**
 * Checks one source for songs the library lacks and songs it changed, and
 * keeps them for the user's approval or, when it syncs without approval,
 * syncs them (see applySourcePending). Part by part (see readSourceParts):
 * each is downloaded and compared on its own, only those that changed since
 * they were last checked, and new songs are written some hundreds at a time.
 * So nothing changed costs one small request, and a check that stopped goes
 * on where it was.
 */
export async function checkSourceForUpdates(
  source: SongSource,
  previous: SourceUpdate | undefined,
  /** Compare every part again, even those that did not change. */
  force: boolean,
  hooks: SongUpdatesHooks,
): Promise<SourceCheck> {
  await adoptReplacedSources(source, hooks.write)
  hooks.expectLong()
  const { checksum, parts, ...read } = await readSourceParts(source)
  let songCount = read.songCount ?? previous?.songCount
  dropOtherParts(source.id, new Set(parts.map((part) => part.name)))
  const checked = readCheckedParts(source.id)
  const due = parts.filter(
    ({ name, hash }) => force || !hash || checked.get(name) !== hash,
  )
  const waiting =
    songsToAdd(source).length > 0 ||
    readChangedSongs(source.id).some((song) => !song.edited)
  const synced: SyncedSongs = { added: [], updated: [] }
  if (previous && due.length === 0 && !(syncsOnItsOwn(source) && waiting)) {
    return {
      update: {
        ...previous,
        name: source.name,
        checksum,
        songCount,
        ...countWaitingSongs(source),
        checkedAt: Date.now(),
        error: undefined,
        httpStatus: undefined,
      },
      synced,
    }
  }

  let stoppedBy: unknown
  try {
    // What an earlier check left waiting, before syncing was on.
    if (syncsOnItsOwn(source)) {
      await applySourcePending(source, synced, hooks)
    }
    const matcher = createExactMatcher({ nameIsEnough: !source.catalogue })
    const fresh: string[] = []
    for (const [place, part] of due.entries()) {
      const songsInPart = await comparePart(source, part, {
        ...hooks,
        matcher,
        known: force ? new Map() : knownSimilarOfPart(source.id, part.name),
      })
      // A source in one piece doesn't say how many songs it has.
      if (parts.length === 1) songCount = songsInPart
      fresh.push(...newSongsOfPart(source.id, part.name))
      const isLast = place === due.length - 1
      if (!isLast && fresh.length < SONGS_PER_WRITE) continue
      if (!syncsOnItsOwn(source)) continue
      // A full write now, the rest with the next parts' songs.
      const songs = fresh.splice(0, isLast ? fresh.length : SONGS_PER_WRITE)
      const before = synced.added.length
      await applySourcePending(source, synced, hooks, { waiting: songs })
      matcher.learn(synced.added.slice(before).map((song) => song.id as number))
    }
  } catch (error) {
    stoppedBy = error
  }
  return {
    update: {
      sourceId: source.id,
      name: source.name,
      checksum: stoppedBy ? (previous?.checksum ?? '') : checksum,
      songCount,
      ...countWaitingSongs(source),
      imported: synced.added.length,
      updated: synced.updated.length,
      checkedAt: stoppedBy ? (previous?.checkedAt ?? 0) : Date.now(),
    },
    synced,
    stoppedBy,
  }
}
