import { inArray } from 'drizzle-orm'

import { getHiddenCategoryIds } from './categories'
import { normalizeForIndex } from './search'
import { findLibraryVersions } from './song-versions/findLibraryVersions'
import { awaitLibraryVersionIndex } from './song-versions/libraryVersionIndex'
import { fillContentHashes } from './source-link/fillContentHashes'
import type {
  DiscoveryCandidateInput,
  DiscoveryMatchResult,
  DiscoveryMatchVerdict,
} from './types'
import { getDatabase } from '../../db'
import { songs } from '../../db/schema'
import { createLogger } from '../../utils/logger'
import { yieldToRequests } from '../../utils/requestPriority'
import { HeavyJobStoppedError } from '../heavy-work/errors'
import { runHeavyJob } from '../heavy-work/runHeavyJob'

const logger = createLogger('song-discovery')

/** Songs compared with the whole library before other requests get their turn. */
const MATCHED_PER_TURN = 10

/** Below this fuzzy score a candidate is treated as genuinely new, not similar. */
const SIMILAR_MIN_SCORE = 0.55

/** The page sends its songs 500 at a time: the next ones find the process ready. */
const KEEP_MS = 10_000

/** How many fuzzy version matches to surface per candidate. */
const SIMILAR_LIMIT = 5

/**
 * The cheap exact-match indexes over the whole library, built once per
 * request: source song → id, `content_hash` → id, `source_filename` → id and
 * `normalizeForIndex(title)` → id. First-writer-wins on collisions — any
 * match means the candidate is present.
 */
interface LibraryExactIndex {
  bySourceSong: Map<string, number>
  byContentHash: Map<string, number>
  byFilename: Map<string, number>
  byNormalizedTitle: Map<string, number>
}

const sourceSongKey = (sourceId: string, sourceSongId: string) =>
  `${sourceId}\n${sourceSongId}`

/**
 * Case-insensitive title key. `normalizeForIndex` strips diacritics + punctuation
 * but does NOT lowercase (FTS lowercases at tokenization time, so it doesn't need
 * to). Our exact-title dedup compares strings directly, so we must lowercase —
 * otherwise "Am primit darul ceresc" wouldn't match a library "Am primit Darul
 * Ceresc", the song would show as new forever, yet the importer (which keys on
 * LOWER(title)) would skip it as a duplicate. Keep this consistent with the
 * importer's case-insensitive title match.
 */
function normalizeTitleKey(title: string): string {
  return normalizeForIndex(title).toLowerCase()
}

/** Reads the library's songs (these, or all) into the indexes. */
function addToExactIndex(index: LibraryExactIndex, songIds?: number[]): void {
  fillContentHashes()
  const libraryRows = getDatabase()
    .select({
      id: songs.id,
      title: songs.title,
      sourceFilename: songs.sourceFilename,
      sourceId: songs.sourceId,
      sourceSongId: songs.sourceSongId,
      contentHash: songs.contentHash,
    })
    .from(songs)
    .where(songIds && inArray(songs.id, songIds))
    .all()

  const { bySourceSong, byContentHash, byFilename, byNormalizedTitle } = index
  for (const row of libraryRows) {
    if (row.sourceId && row.sourceSongId) {
      const key = sourceSongKey(row.sourceId, row.sourceSongId)
      if (!bySourceSong.has(key)) bySourceSong.set(key, row.id)
    }
    if (row.contentHash && !byContentHash.has(row.contentHash)) {
      byContentHash.set(row.contentHash, row.id)
    }
    if (row.sourceFilename && !byFilename.has(row.sourceFilename)) {
      byFilename.set(row.sourceFilename, row.id)
    }
    const normTitle = normalizeTitleKey(row.title)
    if (normTitle && !byNormalizedTitle.has(normTitle)) {
      byNormalizedTitle.set(normTitle, row.id)
    }
  }
}

function buildLibraryExactIndex(): LibraryExactIndex {
  const index: LibraryExactIndex = {
    bySourceSong: new Map(),
    byContentHash: new Map(),
    byFilename: new Map(),
    byNormalizedTitle: new Map(),
  }
  addToExactIndex(index)
  return index
}

/** Whether the candidate exactly matches a library song by filename or title (no lyrics: the caller has none). */
function hasExactName(
  index: LibraryExactIndex,
  candidate: { title: string; sourceFilename: string | null },
): boolean {
  if (
    candidate.sourceFilename &&
    index.byFilename.has(candidate.sourceFilename)
  ) {
    return true
  }
  const normTitle = normalizeTitleKey(candidate.title)
  return normTitle.length > 0 && index.byNormalizedTitle.has(normTitle)
}

/**
 * Classifies a batch of external (not-yet-imported) songs against the local
 * library so the song-discovery screen can show ONLY the ones the user lacks
 * and flag the ones that look like an existing song.
 *
 * Combined dedup, in increasing cost order — the cheap exact passes short-
 * circuit so the expensive FTS-backed fuzzy pass only runs for candidates
 * none of them found:
 *   1. the same source and source song id → 'exact-source'
 *   2. the same lyrics fingerprint        → 'exact-lyrics'
 *   3. exact `source_filename` match      → 'exact-filename'
 *   4. exact normalized-title match       → 'exact-title'
 *   5. fuzzy version match against the whole library (findLibraryVersions)
 *      → 'similar' (with matches) else 'new'
 *
 * The exact passes read the whole library, in a helper (exactMatchJob); the
 * fuzzy one uses the index this process keeps, some songs at a time.
 */
export async function matchCandidatesAgainstLibrary(
  candidates: readonly DiscoveryCandidateInput[],
): Promise<DiscoveryMatchResult[]> {
  if (candidates.length === 0) return []
  try {
    const inLibrary = await runHeavyJob<DiscoveryMatchResult[]>(
      'songs-exact-match',
      candidates,
      { keepMs: KEEP_MS },
    )
    const exact = new Map(inLibrary.map((match) => [match.tempId, match]))
    const others = candidates.filter((c) => !exact.has(c.tempId))
    const versions = new Map(
      (await matchVersionsInTurns(others)).map((match) => [
        match.tempId,
        match,
      ]),
    )
    return candidates.map(
      ({ tempId }) =>
        (exact.get(tempId) ?? versions.get(tempId)) as DiscoveryMatchResult,
    )
  } catch (error) {
    // Not "new", which would add songs the library has: it may be tried again.
    if (error instanceof HeavyJobStoppedError) throw error
    logger.error(`matchCandidatesAgainstLibrary failed: ${error}`)
    // Fail open: treat everything as new so the operator can still review/import
    // rather than losing the whole batch to one bad query.
    return candidates.map((candidate) => ({
      tempId: candidate.tempId,
      verdict: 'new' as const,
      exactSongId: null,
      similar: [],
    }))
  }
}

/** Finds the songs the library has, batch after batch. */
export interface ExactMatcher {
  /** Those of the songs the library has, by `tempId`. */
  match: (
    candidates: readonly DiscoveryCandidateInput[],
  ) => Map<string, DiscoveryMatchResult>
  /** These songs are in the library since. */
  learn: (songIds: number[]) => void
}

/**
 * The exact passes, against the library as it was at the first batch: its
 * indexes built once (a song source's check matches thousands of songs a
 * batch at a time, so they are never all in memory). Without `nameIsEnough`,
 * a song of which the library has only the file name or the title (another
 * book's version, or another song) is not that one.
 */
export function createExactMatcher({ nameIsEnough = true } = {}): ExactMatcher {
  let index: LibraryExactIndex | null = null
  return {
    match: (candidates) => {
      index ??= buildLibraryExactIndex()
      const found = new Map<string, DiscoveryMatchResult>()
      for (const candidate of candidates) {
        const hit = exactMatch(index, candidate, nameIsEnough)
        if (!hit) continue
        const [verdict, exactSongId] = hit
        const { tempId } = candidate
        found.set(tempId, { tempId, verdict, exactSongId, similar: [] })
      }
      return found
    },
    learn: (songIds) => {
      if (index && songIds.length > 0) addToExactIndex(index, songIds)
    },
  }
}

function exactMatch(
  index: LibraryExactIndex,
  candidate: DiscoveryCandidateInput,
  nameIsEnough: boolean,
): [DiscoveryMatchVerdict, number] | null {
  const { sourceId, sourceSongId, fingerprint, sourceFilename } = candidate
  if (sourceId && sourceSongId) {
    const hit = index.bySourceSong.get(sourceSongKey(sourceId, sourceSongId))
    if (hit != null) return ['exact-source', hit]
  }
  if (fingerprint) {
    const hit = index.byContentHash.get(fingerprint)
    if (hit != null) return ['exact-lyrics', hit]
  }
  if (!nameIsEnough) return null
  if (sourceFilename) {
    const hit = index.byFilename.get(sourceFilename)
    if (hit != null) return ['exact-filename', hit]
  }
  // The title, case-insensitive like the importer.
  const normTitle = normalizeTitleKey(candidate.title)
  const hit = normTitle ? index.byNormalizedTitle.get(normTitle) : undefined
  return hit != null ? ['exact-title', hit] : null
}

/**
 * The fuzzy pass, for songs none of the exact ones found: 'similar' to the
 * library songs they may be versions of, or 'new'.
 */
export function matchVersions(
  candidates: readonly DiscoveryCandidateInput[],
): DiscoveryMatchResult[] {
  if (candidates.length === 0) return []
  const hiddenCategoryIds = getHiddenCategoryIds()
  return candidates.map(({ tempId, title, lyrics }) => {
    const similar = findLibraryVersions(title, lyrics, {
      limit: SIMILAR_LIMIT,
      minScore: SIMILAR_MIN_SCORE,
      hiddenCategoryIds,
    })
    return {
      tempId,
      verdict: similar.length > 0 ? 'similar' : 'new',
      exactSongId: null,
      similar,
    }
  })
}

/** matchVersions some songs at a time: the server's requests go in between. */
export async function matchVersionsInTurns(
  candidates: readonly DiscoveryCandidateInput[],
): Promise<DiscoveryMatchResult[]> {
  const results: DiscoveryMatchResult[] = []
  if (candidates.length > 0) await awaitLibraryVersionIndex()
  for (let at = 0; at < candidates.length; at += MATCHED_PER_TURN) {
    if (at > 0) await yieldToRequests()
    results.push(...matchVersions(candidates.slice(at, at + MATCHED_PER_TURN)))
  }
  return results
}

/**
 * The source's songs the library has under neither their id there, their
 * file name nor their title (without `nameIsEnough`, only their id): cheap
 * (one pass over the library, then lookups), no similarity.
 */
export function keepNotInLibrary<
  T extends { id: string; title: string; sourceFilename: string | null },
>(
  candidates: readonly T[],
  { sourceId, nameIsEnough }: { sourceId: string; nameIsEnough: boolean },
): T[] {
  if (candidates.length === 0) return []
  const index = buildLibraryExactIndex()
  return candidates.filter(
    (candidate) =>
      !index.bySourceSong.has(sourceSongKey(sourceId, candidate.id)) &&
      !(nameIsEnough && hasExactName(index, candidate)),
  )
}
