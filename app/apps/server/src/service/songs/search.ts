import { joinSearchTitles } from './parseAlternateTitles'
import { SONGS_FTS_TABLE } from './song-search/fetchSongCandidates'
import { songSearchCache } from './song-search/songSearchCache'
import {
  refreshLibrarySong,
  removeLibrarySong,
  resetLibraryVersionIndex,
  warmUpLibraryVersionIndex,
} from './song-versions/libraryVersionIndex'
import { SONG_INDEX_ROWS_SQL } from './songIndexRowsSql'
import { getRawDatabase } from '../../db'
import { createLogger } from '../../utils/logger'
import { decodeHtmlEntities } from '../text-search/text/decodeHtmlEntities'
import { joinedTokens } from '../text-search/text/joinedTokens'
import { joinedWordVariants } from '../text-search/text/joinedWordVariants'
import {
  getVocabulary,
  isVocabularyLoaded,
  resetVocabulary,
  updateVocabulary,
} from '../text-search/vocabularyStore'

const logger = createLogger('song-search')

/**
 * Clears the search results cache (call when index is updated)
 */
export function clearSearchCache(): void {
  songSearchCache.clear()
  logger.debug('Search cache cleared')
}

/**
 * Normalizes text by removing diacritics (accents)
 * e.g., "în" -> "in", "ă" -> "a", "ș" -> "s"
 */
function removeDiacritics(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

/**
 * Normalizes text for FTS indexing:
 * - Decodes HTML entities (slide content is stored escaped, so an apostrophe
 *   arrives as `&#039;` and would otherwise tokenise into a stray "039")
 * - Replaces punctuation with spaces (so "să-nfăptuiesc" becomes "să nfăptuiesc")
 * - Adds the joined spellings of hyphen/apostrophe words, so "ne-ncetat",
 *   "ne'ncetat", "nencetat" and "neîncetat" all find each other
 * - Expands Romanian contractions (n- prefix) for better searchability
 * - Diacritics are handled by the FTS5 tokenizer (remove_diacritics 2)
 *
 * Romanian linguistic patterns handled:
 * - "să-nfăptuiesc" → "sa nfaptuiesc faptuiesc … sanfaptuiesc sainfaptuiesc"
 * - "ne-ncetat" → "ne ncetat cetat … nencetat neincetat"
 * - "n-am" → "n am am" (expands contraction; too short to join)
 * - "s-a" → "s a" (reflexive pronoun contraction)
 */
export function normalizeForIndex(text: string): string {
  const plain = removeDiacritics(
    decodeHtmlEntities(text.replace(/<[^>]+>/g, ' ')),
  )

  // Whole-text passes rather than a loop over every token: a fresh
  // install indexes ~26k songs (24 MB of lyrics) before it answers, and
  // the per-token version took ~5 s of that.
  // Replace ALL punctuation (commas, hyphens, periods, etc.) with spaces,
  // then expand Romanian n- contractions: a word starting with "n" followed
  // by a consonant is often "în" + word ("nfaptuiesc" = "infaptuiesc"), so
  // "faptuiesc" is indexed after it too.
  const words = plain
    .replace(NON_WORD_RE, ' ')
    .trim()
    .replace(CONTRACTED_N_RE, '$1 $2')
  const parts = words.length > 0 ? [words] : []

  // Joined spellings are appended after the text rather than inserted next
  // to their word, so the phrase order of the original stays intact for
  // phrase queries and phrase scoring.
  for (const token of joinedTokens(plain)) {
    parts.push(...joinedWordVariants(token.toLowerCase()))
  }

  // Single-character tokens stay in the index. They are linguistically
  // meaningful — the Romanian clitic contractions split into them at
  // tokenization ("m-a" → "m a") and a user typing the exact title needs
  // those tokens to land an exact phrase match in FTS.
  return parts.join(' ')
}

const NON_WORD_RE = /[^\p{L}\p{N}]+/gu
/** A word of three or more letters starting with "n" and then no vowel. */
const CONTRACTED_N_RE = /(?<=^| )([nN]([^ aeiouAEIOU][^ ]+))/g

/** Updates the FTS index for a specific song. */
export function updateSearchIndex(songId: number): void {
  try {
    logger.debug(`Updating search index for song: ${songId}`)

    const db = getRawDatabase()

    // Get song title and category name
    const songQuery = db.query(`
      SELECT s.title, s.alternate_titles, sc.name as category_name
      FROM songs s
      LEFT JOIN song_categories sc ON s.category_id = sc.id
      WHERE s.id = ?
    `)
    const song = songQuery.get(songId) as {
      title: string
      alternate_titles: string | null
      category_name: string | null
    } | null

    if (!song) {
      logger.debug(`Song not found for indexing: ${songId}`)
      return
    }

    // Get all slide content for this song
    const slidesQuery = db.query(
      'SELECT content FROM song_slides WHERE song_id = ? ORDER BY sort_order ASC',
    )
    const slides = slidesQuery.all(songId) as { content: string }[]
    const combinedContent = slides.map((s) => s.content).join(' ')

    // Normalize text for indexing (replace hyphens with spaces for better matching)
    const normalizedTitle = normalizeForIndex(
      joinSearchTitles(song.title, song.alternate_titles),
    )
    const normalizedCategory = normalizeForIndex(song.category_name ?? '')
    const normalizedContent = normalizeForIndex(combinedContent)

    // Update standard FTS index: its row is the song's own rowid (T-218)
    const removed = indexedSongWords([songId])
    db.query('DELETE FROM songs_fts WHERE rowid = ?').run(songId)
    db.query(`
      INSERT INTO songs_fts (rowid, song_id, title, category_name, content)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      songId,
      songId,
      normalizedTitle,
      normalizedCategory,
      normalizedContent,
    )

    // A song saved a moment ago is found with a typo straight away.
    updateVocabulary(SONGS_FTS_TABLE, removed, [
      indexedWords([normalizedTitle, normalizedCategory, normalizedContent]),
    ])
    // …and compared as a version with what it says now.
    refreshLibrarySong(songId)

    // The result cache holds whole result sets keyed by query, so an edited
    // title stays unfindable for the cache's lifetime unless it is dropped.
    clearSearchCache()

    logger.debug(`Search index updated for song: ${songId}`)
  } catch (error) {
    logger.error(`Failed to update search index: ${error}`)
  }
}

/** Removes a song from the FTS index. */
export function removeFromSearchIndex(songId: number): void {
  try {
    logger.debug(`Removing song from search index: ${songId}`)

    const db = getRawDatabase()
    const removed = indexedSongWords([songId])
    db.query('DELETE FROM songs_fts WHERE rowid = ?').run(songId)
    updateVocabulary(SONGS_FTS_TABLE, removed, [])
    removeLibrarySong(songId)

    // Otherwise a deleted song keeps showing up in cached result sets.
    clearSearchCache()

    logger.debug(`Song removed from search index: ${songId}`)
  } catch (error) {
    logger.error(`Failed to remove from search index: ${error}`)
  }
}

/**
 * Updates the FTS index for all songs in a category
 * Called when a category name is updated
 */
export function updateSearchIndexByCategory(categoryId: number): void {
  try {
    logger.debug(`Updating search index for category: ${categoryId}`)

    const db = getRawDatabase()
    const songsQuery = db.query('SELECT id FROM songs WHERE category_id = ?')
    const songs = songsQuery.all(categoryId) as { id: number }[]

    for (const song of songs) {
      updateSearchIndex(song.id)
    }

    logger.debug(`Updated ${songs.length} songs for category: ${categoryId}`)
  } catch (error) {
    logger.error(`Failed to update search index for category: ${error}`)
  }
}

/**
 * Indexes the songs for search inside the caller's transaction (a sync
 * applying them): their rows replaced in the FTS index, with JavaScript
 * normalization (Romanian contractions expanded), and the caches that
 * depend on the index told.
 */
export function writeSongsSearchIndex(songIds: number[]): void {
  for (let at = 0; at < songIds.length; at += SONGS_PER_INDEX_WRITE) {
    indexSongs(songIds.slice(at, at + SONGS_PER_INDEX_WRITE))
  }
}

/**
 * Songs indexed a statement: their ids are bound one each, under any
 * SQLite's limit on bound parameters (999 in older builds); a slice of a
 * first sync in memory holds over a thousand songs.
 */
const SONGS_PER_INDEX_WRITE = 500

/** writeSongsSearchIndex for at most SONGS_PER_INDEX_WRITE songs. */
function indexSongs(songIds: number[]): void {
  const db = getRawDatabase()
  const placeholders = songIds.map(() => '?').join(',')
  const songs = db
    .query(`${SONG_INDEX_ROWS_SQL} WHERE s.id IN (${placeholders})`)
    .all(...songIds) as Array<{
    id: number
    title: string
    alternate_titles: string | null
    category_name: string
    content: string
  }>
  const removed = indexedSongWords(songIds)
  db.query(`DELETE FROM songs_fts WHERE rowid IN (${placeholders})`).run(
    ...songIds,
  )
  const ftsInsert = db.query(
    'INSERT INTO songs_fts (rowid, song_id, title, category_name, content) VALUES (?, ?, ?, ?, ?)',
  )
  const tracksVocabulary = isVocabularyLoaded(SONGS_FTS_TABLE)
  const added: string[][] = []
  for (const song of songs) {
    const title = normalizeForIndex(
      joinSearchTitles(song.title, song.alternate_titles),
    )
    const category = normalizeForIndex(song.category_name)
    const content = normalizeForIndex(song.content)
    ftsInsert.run(song.id, song.id, title, category, content)
    if (tracksVocabulary) added.push(indexedWords([title, category, content]))
  }
  clearSearchCache()
  for (const songId of songIds) refreshLibrarySong(songId)
  // The vocabulary takes these songs' words, instead of being dropped: a
  // first sync indexes a library slice by slice, and every search between
  // two slices then reloaded it whole (up to ~0.7 s on a phone). Last, so
  // nothing here fails after it.
  updateVocabulary(SONGS_FTS_TABLE, removed, added)
}

/**
 * The words of these songs' rows in the FTS index, one list per row, for a
 * loaded vocabulary to forget before the rows change (none when it isn't
 * loaded: the next search reads it whole).
 */
function indexedSongWords(songIds: number[]): string[][] {
  if (!isVocabularyLoaded(SONGS_FTS_TABLE)) return []
  const placeholders = songIds.map(() => '?').join(',')
  const rows = getRawDatabase()
    .query(
      `SELECT title, category_name, content FROM songs_fts WHERE rowid IN (${placeholders})`,
    )
    .all(...songIds) as IndexedSongTexts[]
  return rows.map((row) =>
    indexedWords([row.title, row.category_name, row.content]),
  )
}

interface IndexedSongTexts {
  title: string | null
  category_name: string | null
  content: string | null
}

/**
 * Batch updates the FTS index for multiple songs in a single transaction
 * Uses JavaScript normalization to properly expand Romanian contractions
 */
export function batchUpdateSearchIndex(songIds: number[]): void {
  if (songIds.length === 0) return

  try {
    const totalStart = performance.now()
    logger.debug(`Batch updating search index for ${songIds.length} songs`)
    const db = getRawDatabase()
    // IMMEDIATE: the song updates' worker writes too; a deferred
    // transaction that read first fails at once ("database is locked")
    // when another connection wrote meanwhile, instead of waiting its turn.
    db.run('BEGIN IMMEDIATE')
    try {
      writeSongsSearchIndex(songIds)
      db.run('COMMIT')
    } catch (error) {
      db.run('ROLLBACK')
      throw error
    }
    logger.debug(
      `[PERF] Search index update: ${(performance.now() - totalStart).toFixed(2)}ms`,
    )
  } catch (error) {
    logger.error(`Failed to batch update search index: ${error}`)
  }
}

/**
 * Warms up the songs FTS index by loading its vocabulary (the typo lookup),
 * which reads the whole index into the OS page cache on the way, and the
 * library version index, so the first "possible versions" is instant.
 */
export async function warmupSearchIndex(): Promise<void> {
  const startTime = performance.now()
  try {
    getVocabulary(SONGS_FTS_TABLE)
    await warmUpLibraryVersionIndex()
  } catch (error) {
    logger.warning(`FTS warmup skipped: ${error}`)
  }
  const elapsed = performance.now() - startTime
  logger.info(`FTS index warmup completed in ${elapsed.toFixed(1)}ms`)
}

const PROGRESS_EVERY_SONGS = 1000

/**
 * Rebuilds the entire search index
 * Uses JavaScript normalization to properly expand Romanian contractions
 * and handle hyphenated words for better searchability.
 * `onProgress` hears songs indexed of all songs (the start-up loading page).
 */
export function rebuildSearchIndex(
  onProgress?: (done: number, total: number) => void,
): void {
  try {
    logger.info('Rebuilding search index...')

    const db = getRawDatabase()

    // Fetch all songs with their content
    const songs = db.query(SONG_INDEX_ROWS_SQL).all() as Array<{
      id: number
      title: string
      alternate_titles: string | null
      category_name: string
      content: string
    }>

    logger.info(`Found ${songs.length} songs to index`)

    // Use a transaction for atomicity
    db.run('BEGIN TRANSACTION')

    try {
      // Clear existing indexes
      db.run('DELETE FROM songs_fts')

      // Prepare insert statements
      const ftsInsert = db.prepare(`
        INSERT INTO songs_fts (rowid, song_id, title, category_name, content)
        VALUES (?, ?, ?, ?, ?)
      `)

      // Insert each song with normalized content
      onProgress?.(0, songs.length)
      for (const [index, song] of songs.entries()) {
        if (index % PROGRESS_EVERY_SONGS === 0)
          onProgress?.(index, songs.length)
        const normalizedTitle = normalizeForIndex(
          joinSearchTitles(song.title, song.alternate_titles),
        )
        const normalizedCategory = normalizeForIndex(song.category_name)
        const normalizedContent = normalizeForIndex(song.content)

        ftsInsert.run(
          song.id,
          song.id,
          normalizedTitle,
          normalizedCategory,
          normalizedContent,
        )
      }

      db.run('COMMIT')
      onProgress?.(songs.length, songs.length)

      // Clear the search cache and vocabulary since the index changed
      clearSearchCache()
      resetVocabulary(SONGS_FTS_TABLE)
      resetLibraryVersionIndex()

      logger.info(`Search index rebuilt: ${songs.length} songs indexed`)
    } catch (error) {
      db.run('ROLLBACK')
      throw error
    }
  } catch (error) {
    logger.error(`Failed to rebuild search index: ${error}`)
  }
}

const WORD_RE = /[\p{L}\p{N}]+/gu

/** The words the FTS tokenizer stores for a row's normalized columns. */
function indexedWords(columns: (string | null)[]): string[] {
  return columns.join(' ').toLowerCase().match(WORD_RE) ?? []
}
