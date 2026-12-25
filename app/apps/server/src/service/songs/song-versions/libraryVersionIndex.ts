import { contentWords, lyricsTokens, tokenize } from './versionWords'
import { toWordSet, type WordSet, wordSetSize } from './wordSet'
import { getRawDatabase } from '../../../db'
import { createLogger } from '../../../utils/logger'

const logger = createLogger('song-versions')

export interface LibrarySong {
  id: number
  categoryId: number | null
  /** The distinctive words of the title and of the lyrics. */
  title: WordSet
  lyrics: WordSet
}

/**
 * The library's songs as word sets, with, for each word, the songs whose
 * title or lyrics hold it: comparing a song with the whole library is then
 * a walk over the songs that share its words, not a query per song.
 * A saved song takes a new place and its old one is emptied (null), so a
 * posting may point at an empty place.
 */
export interface LibraryVersionIndex {
  songs: Array<LibrarySong | null>
  placeOf: Map<number, number>
  wordIds: Map<string, number>
  /** How many distinctive words each song's title has, by place. */
  titleSizes: number[]
  /** Word id → places in `songs` whose title holds it. */
  titlePostings: number[][]
  /** Word id → places in `songs` whose lyrics hold it. */
  lyricsPostings: number[][]
}

interface SongRow {
  id: number
  category_id: number | null
  title: string
  lyrics: string
}

// Each song's slides read through its own index entry, so a page of songs
// costs only its songs (a join materialised every slide of the library).
const SONG_ROWS_SQL = `SELECT s.id, s.category_id, s.title,
       COALESCE((SELECT GROUP_CONCAT(content, ' ')
                 FROM (SELECT content FROM song_slides
                       WHERE song_id = s.id ORDER BY sort_order)), '') AS lyrics
FROM songs s`

/**
 * Songs read at a time: a few tens of ms each, and never the whole
 * library's lyrics in memory at once (that took hundreds of MB).
 */
const SONGS_PER_PAGE = 250

const pageQuery = () =>
  getRawDatabase().query(
    `${SONG_ROWS_SQL} WHERE s.id > ? ORDER BY s.id LIMIT ?`,
  )

/** An index being read in song id order, up to `lastId`. */
interface IndexBuild {
  index: LibraryVersionIndex
  lastId: number
}

let cached: LibraryVersionIndex | null = null
/** The start-up warm-up's build, until it or a first use finishes it. */
let warming: IndexBuild | null = null
/** The warm-up under way: whoever needs the index waits for this one. */
let warmUp: Promise<void> | null = null
/** Bumped by every change to the library: what is derived from the index is stale once it moves. */
let generation = 0
/** Where a built index can be borrowed from instead of reading the library (see borrowLibraryVersionIndexFrom). */
let lender: (() => Promise<LibraryVersionIndex | null>) | null = null
/** The songs changed here since last taken, once tracked (see trackLibrarySongChanges). */
let changedSongs: Set<number> | null = null

/**
 * The index, built on first use (or at start-up) and kept up to date. A
 * first use during the warm-up reads only the songs it has not reached yet,
 * all at once: a request waits for `warmUpLibraryVersionIndex` first.
 */
export function getLibraryVersionIndex(): LibraryVersionIndex {
  if (cached) return cached
  const start = performance.now()
  const build = warming ?? { index: emptyIndex(), lastId: 0 }
  const page = pageQuery()
  let more = true
  while (more) more = readPage(build, page)
  return finish(build, start)
}

/**
 * Builds the index in short steps, at start-up and before a request that
 * needs it, letting the requests waiting in between be answered: built in
 * one go it held every request for seconds on a large library, the
 * projection's first slide included (T-139, T-390). A song saved meanwhile
 * goes into the build, never throws it away: a first use after that would
 * build it in one go again.
 */
export function warmUpLibraryVersionIndex(): Promise<void> {
  if (cached) return Promise.resolve()
  warmUp ??= buildInSteps().finally(() => {
    warmUp = null
  })
  return warmUp
}

async function buildInSteps(): Promise<void> {
  // From the start again when the whole library changed meanwhile.
  while (!cached) {
    const start = performance.now()
    const build: IndexBuild = { index: emptyIndex(), lastId: 0 }
    warming = build
    const page = pageQuery()
    // Until it is whole, by this or by a first use that could not wait.
    while (warming === build) {
      if (readPage(build, page))
        await new Promise((resolve) => setTimeout(resolve, 0))
      else finish(build, start)
    }
  }
}

/**
 * Another thread's built index, borrowed before a comparison instead of
 * reading the whole library again: the song updates' worker borrows the
 * server's, a copy in under a second where building it takes seconds (and
 * over ten on a busy machine) on a large library.
 */
export function borrowLibraryVersionIndexFrom(
  lend: () => Promise<LibraryVersionIndex | null>,
): void {
  lender = lend
}

/** Before comparing with the library: borrows a built index when one can be (else the first use builds it). */
export async function prepareLibraryVersionIndex(): Promise<void> {
  if (cached || !lender) return
  const index = await lender()
  if (index && !cached) {
    cached = index
    warming = null
  }
}

/** The index when it is built, never building it: what a borrower gets. */
export function builtLibraryVersionIndex(): LibraryVersionIndex | null {
  return cached
}

/** From now on, remembers the songs saved or deleted here (the song updates' worker tells the server). */
export function trackLibrarySongChanges(): void {
  changedSongs ??= new Set()
}

/** The songs saved or deleted here since last asked, once tracked. */
export function takeChangedLibrarySongs(): number[] {
  const ids = [...(changedSongs ?? [])]
  changedSongs?.clear()
  return ids
}

/** Changes with every change to the library: what is derived from the index is stale once it moves. */
export function libraryIndexGeneration(): number {
  return generation
}

/** After the whole library changed: the next comparison rebuilds the index. */
export function resetLibraryVersionIndex(): void {
  generation++
  cached = null
  warming = null
}

/** A song was saved: the index holds its current title, lyrics and category. */
export function refreshLibrarySong(songId: number): void {
  removeLibrarySong(songId)
  const index = indexHolding(songId)
  if (!index) return
  const row = getRawDatabase()
    .query(`${SONG_ROWS_SQL} WHERE s.id = ?`)
    .get(songId) as SongRow | null
  if (row) addSong(index, row)
}

/** A song was deleted: it no longer comes back as a version. */
export function removeLibrarySong(songId: number): void {
  generation++
  changedSongs?.add(songId)
  const index = indexHolding(songId)
  if (!index) return
  const place = index.placeOf.get(songId)
  if (place === undefined) return
  index.songs[place] = null
  index.placeOf.delete(songId)
}

/**
 * The index a song's change goes into: none before it is built, and none
 * for a song the warm-up has not read yet (it reads it as it is then).
 */
function indexHolding(songId: number): LibraryVersionIndex | null {
  if (cached) return cached
  if (warming && songId <= warming.lastId) return warming.index
  return null
}

/** Reads the songs after the build's last one; false once the library's end is reached. */
function readPage(
  build: IndexBuild,
  page: ReturnType<typeof pageQuery>,
): boolean {
  const rows = page.all(build.lastId, SONGS_PER_PAGE) as SongRow[]
  for (const row of rows) addSong(build.index, row)
  build.lastId = rows.at(-1)?.id ?? build.lastId
  // The page's lyrics are garbage now: collected in the background, they
  // never pile up (about 40 MB of a 26,000-song library's index build).
  Bun.gc(false)
  return rows.length === SONGS_PER_PAGE
}

function finish(build: IndexBuild, start: number): LibraryVersionIndex {
  cached = build.index
  warming = null
  logBuilt(build.index, start)
  return build.index
}

function logBuilt(index: LibraryVersionIndex, start: number): void {
  logger.info(
    `Library version index: ${index.placeOf.size} songs, ${index.wordIds.size} words in ${(performance.now() - start).toFixed(0)}ms`,
  )
}

function emptyIndex(): LibraryVersionIndex {
  return {
    songs: [],
    placeOf: new Map(),
    wordIds: new Map(),
    titleSizes: [],
    titlePostings: [],
    lyricsPostings: [],
  }
}

function addSong(index: LibraryVersionIndex, row: SongRow): void {
  const assign = (word: string) => {
    let id = index.wordIds.get(word)
    if (id === undefined) {
      id = index.wordIds.size
      index.wordIds.set(word, id)
      index.titlePostings.push([])
      index.lyricsPostings.push([])
    }
    return id
  }
  const song: LibrarySong = {
    id: row.id,
    categoryId: row.category_id,
    title: toWordSet(contentWords(tokenize(row.title)), assign),
    lyrics: toWordSet(contentWords(lyricsTokens(row.lyrics)), assign),
  }
  const place = index.songs.length
  index.songs.push(song)
  index.titleSizes.push(wordSetSize(song.title))
  index.placeOf.set(song.id, place)
  // `assign` gave every id of the song its postings lists.
  for (const id of song.title.ids) index.titlePostings[id]!.push(place)
  for (const id of song.lyrics.ids) index.lyricsPostings[id]!.push(place)
}
