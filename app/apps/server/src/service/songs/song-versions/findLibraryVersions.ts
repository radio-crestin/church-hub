import { getLibraryVersionIndex } from './libraryVersionIndex'
import {
  LYRICS_MATCH_THRESHOLD,
  MIN_LYRICS_CONTENT_WORDS,
  mostScore,
  scoreVersionPair,
  type VersionWords,
} from './scoreVersionPair'
import { contentWords, lyricsTokens, tokenize } from './versionWords'
import { toWordSet, wordSetSize } from './wordSet'
import { getHiddenCategoryIds } from '../categories'
import { describeSuggestedSongs } from '../describeSuggestedSongs'
import type { SongVersionSuggestion } from '../types'

export interface FindLibraryVersionsOptions {
  limit?: number
  minScore?: number
  excludeSongIds?: readonly number[]
  /** The hidden categories, when the caller has them (it asks for many songs). */
  hiddenCategoryIds?: readonly number[]
}

/**
 * The library songs most likely to be versions of a song given by its title
 * and lyrics (slide HTML), best first (see `scoreVersionPair`). Every song
 * that could reach `minScore` is considered: those sharing a distinctive
 * title word, and those holding enough of its lyrics to be a re-titled
 * version. Songs in a hidden category never come back.
 */
export function findLibraryVersions(
  title: string,
  lyrics: string,
  {
    limit = 5,
    minScore = 0.55,
    excludeSongIds = [],
    hiddenCategoryIds = getHiddenCategoryIds(),
  }: FindLibraryVersionsOptions = {},
): SongVersionSuggestion[] {
  const index = getLibraryVersionIndex()
  const idOf = (word: string) => index.wordIds.get(word) ?? null
  const subject: VersionWords = {
    title: toWordSet(contentWords(tokenize(title)), idOf),
    lyrics: toWordSet(contentWords(lyricsTokens(lyrics)), idOf),
  }
  const hidden = new Set(hiddenCategoryIds)
  const excluded = new Set(excludeSongIds)

  const scored: Array<
    Pick<SongVersionSuggestion, 'songId' | 'score' | 'reason'>
  > = []
  for (const place of candidatePlaces(subject, minScore)) {
    const song = index.songs[place]
    if (!song || excluded.has(song.id)) continue
    if (song.categoryId !== null && hidden.has(song.categoryId)) continue
    const { score, reason } = scoreVersionPair(subject, song)
    if (score >= minScore) scored.push({ songId: song.id, score, reason })
  }
  scored.sort((a, b) => b.score - a.score || a.songId - b.songId)
  return describeSuggestedSongs(
    scored.slice(0, limit).map((song) => ({
      ...song,
      score: Math.round(song.score * 100) / 100,
    })),
  )
}

/** How many of a song's words each library song shares: kept from song to song, a check compares thousands. */
let sharedWords = new Int32Array(0)

/** `sharedWords`, all zero, for a library of this many songs. */
function noSharedWords(songCount: number): Int32Array {
  if (sharedWords.length < songCount) {
    sharedWords = new Int32Array(songCount + 1_000)
  }
  return sharedWords.fill(0)
}

/**
 * The library songs that could score at all: a title alike enough to reach
 * `minScore` with the same lyrics, or lyrics sharing at least
 * `LYRICS_MATCH_THRESHOLD` of the subject's words (a Jaccard that high needs
 * at least that many shared words). Counted from the postings alone: a
 * common title word is in thousands of songs, few of which are looked at.
 */
function candidatePlaces(subject: VersionWords, minScore: number): Set<number> {
  const { songs, titleSizes, titlePostings, lyricsPostings } =
    getLibraryVersionIndex()
  const places = new Set<number>()
  const inTitle = noSharedWords(songs.length)
  const titlePlaces = countPlaces(subject.title.ids, titlePostings, inTitle, 1)
  const titleSize = wordSetSize(subject.title)
  for (let i = 0; i < titlePlaces.length; i++) {
    const place = titlePlaces[i] as number
    const shared = inTitle[place] as number
    const all = titleSize + (titleSizes[place] as number) - shared
    if (mostScore(shared / all) >= minScore) places.add(place)
  }

  const lyricsSize = wordSetSize(subject.lyrics)
  if (lyricsSize < MIN_LYRICS_CONTENT_WORDS) return places
  const needed = Math.ceil(LYRICS_MATCH_THRESHOLD * lyricsSize - 1e-9)
  if (needed > subject.lyrics.ids.length) return places
  const inLyrics = noSharedWords(songs.length)
  for (const place of countPlaces(
    subject.lyrics.ids,
    lyricsPostings,
    inLyrics,
    needed,
  )) {
    places.add(place)
  }
  return places
}

/**
 * Counts in `shared` the words each place holds; returns the places that hold
 * `needed` of them. Loops by index: iterators cost more than the counting.
 */
function countPlaces(
  words: Int32Array,
  postings: number[][],
  shared: Int32Array,
  needed: number,
): number[] {
  const places: number[] = []
  for (const word of words) {
    const posting = postings[word] ?? []
    for (let i = 0; i < posting.length; i++) {
      const place = posting[i] as number
      const count = (shared[place] as number) + 1
      shared[place] = count
      if (count === needed) places.push(place)
    }
  }
  return places
}
