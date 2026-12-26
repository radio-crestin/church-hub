import type { ScreenBackgroundConfig } from '~/features/presentation/types'
import type { OtherVersion } from '~/features/sync/other-versions/otherVersions'

export interface ChordMapping {
  wordIndex: number
  chord: string
  /**
   * The letter of the word the chord starts on (its offset in the word, as
   * slideWords splits it); absent or 0: the word's first letter.
   */
  charIndex?: number
}

export interface SongCategory {
  id: number
  name: string
  priority: number
  songCount: number
  /** 1 = hidden from the song browser (filters + list + search). */
  isHidden: number
  createdAt: number
  updatedAt: number
}

export interface SongTag {
  id: number
  name: string
  sortOrder: number
  songCount: number
  createdAt: number
  updatedAt: number
}

export interface Song {
  id: number
  /** The church's identity for it, the same on every device (links use it). */
  uuid: string
  title: string
  categoryId: number | null
  /**
   * Group this song belongs to (null = standalone / its own canonical
   * version). Members of the same `songGroupId` are versions of the same
   * underlying song.
   */
  songGroupId: number | null
  sourceFilename: string | null
  author: string | null
  copyright: string | null
  ccli: string | null
  tempo: string | null
  timeSignature: string | null
  theme: string | null
  altTheme: string | null
  hymnNumber: string | null
  keyLine: string | null
  presentationOrder: string | null
  presentationCount: number
  lastPresentedAt: number | null
  lastManualEdit: number | null
  /**
   * The song's own background on primary and kiosk screens, or null when the
   * screens' own song backgrounds apply.
   */
  background: ScreenBackgroundConfig | null
  createdAt: number
  updatedAt: number
  /**
   * Tag names attached to this song. Only present on list endpoints that
   * hydrate it (e.g. paginated browse); legacy endpoints leave it undefined.
   */
  tagNames?: string[]
}

/**
 * How one slide departs from the screen's default text style.
 *
 * Every key is optional: an absent key means "follow the screen settings",
 * which is what a slide with no override does entirely. `ranges` offsets are
 * counted over the slide's normalized plain text — the same text the renderer
 * lays out.
 */
export interface SlideStyleRange {
  start: number
  end: number
  bold?: boolean
  italic?: boolean
  underline?: boolean
  /**
   * Multiplier applied to the slide's font size for this run. Runs never
   * overlap — see `flattenSlideStyleRanges` — so a run's size is always
   * relative to the slide, never to another run.
   */
  fontScale?: number
}

export interface SlideStyleOverride {
  /** Multiplier applied to the screen's font size for the whole slide. */
  fontScale?: number
  /** Horizontal text alignment, PowerPoint-style. */
  alignment?: 'left' | 'center' | 'right'
  bold?: boolean
  italic?: boolean
  underline?: boolean
  /** Styling applied to selected runs of the slide's text. */
  ranges?: SlideStyleRange[]
}

export interface SongSlide {
  id: number
  songId: number
  content: string
  chords: ChordMapping[] | null
  sortOrder: number
  label: string | null
  /** Per-slide speaker note (PowerPoint-style). */
  notes: string | null
  /** Per-slide text styling, or null when the screen defaults apply. */
  styleOverrides: SlideStyleOverride | null
  createdAt: number
  updatedAt: number
}

export interface SongWithSlides extends Song {
  slides: SongSlide[]
  category: SongCategory | null
  tags: SongTag[]
  /** Kept when two devices changed the same part (features/sync/other-versions). */
  otherVersions?: OtherVersion[]
}

/** A slide as an editor holds it: `id` is a string until the slide is saved. */
export interface LocalSlide {
  id: string | number
  content: string
  chords?: ChordMapping[] | null
  sortOrder: number
  label?: string | null
  notes?: string | null
  styleOverrides?: SlideStyleOverride | null
}

export interface SlideInput {
  id?: number | string
  content: string
  chords?: ChordMapping[] | null
  sortOrder: number
  label?: string | null
  notes?: string | null
  styleOverrides?: SlideStyleOverride | null
}

export interface UpsertSongInput {
  id?: number
  title: string
  categoryId?: number | null
  sourceFilename?: string | null
  author?: string | null
  copyright?: string | null
  ccli?: string | null
  tempo?: string | null
  timeSignature?: string | null
  theme?: string | null
  altTheme?: string | null
  hymnNumber?: string | null
  keyLine?: string | null
  presentationOrder?: string | null
  presentationCount?: number
  /** The song's own background; null clears it, omitted leaves it as it is. */
  background?: ScreenBackgroundConfig | null
  slides?: SlideInput[]
  /**
   * Replaces the song's tag assignments. When omitted the existing
   * assignments are left untouched; an empty array clears them.
   */
  tagIds?: number[]
}

export interface UpsertSlideInput {
  id?: number
  songId: number
  content: string
  /** Omitted or null clears them: send the slide's own to keep them. */
  chords?: ChordMapping[] | null
  sortOrder?: number
  label?: string | null
  notes?: string | null
  styleOverrides?: SlideStyleOverride | null
}

export interface UpsertCategoryInput {
  id?: number
  name: string
  priority?: number
  /** 1 = hide the category (and its songs); 0 = show. */
  isHidden?: number
}

export interface UpsertTagInput {
  id?: number
  name: string
  sortOrder?: number
}

export interface SongSearchResult {
  id: number
  title: string
  categoryId: number | null
  categoryName: string | null
  keyLine: string | null
  highlightedTitle: string
  matchedContent: string
  presentationCount: number
  score: number
}

export interface AISearchResult extends SongSearchResult {
  aiRelevanceScore?: number
}

export interface AISearchResponse {
  results: AISearchResult[]
  termsUsed: string[]
  totalCandidates: number
  processingTimeMs: number
}

/**
 * A song group groups multiple `Song` rows that are versions of the same
 * underlying piece (translations, lyric edits, denominational variants).
 * Members keep their own rows; the group records the relationship.
 */
export interface SongGroupMember {
  songId: number
  title: string
  isPrimary: boolean
  hymnNumber: string | null
  author: string | null
  keyLine: string | null
  categoryName: string | null
}

export interface SongGroup {
  id: number
  canonicalTitle: string
  primarySongId: number | null
  memberSongIds: number[]
  members: SongGroupMember[]
  createdAt: number
  updatedAt: number
}

/**
 * A candidate that the server believes is a version of a given song.
 * Surfaced as a "Sugestii" section on the song detail page so the operator
 * can accept ("aceeași cântare") or dismiss it.
 */
/**
 * A different song on the same theme as the opened one (never one of its
 * versions), from `GET /api/songs/:id/same-theme`.
 */
export interface SongThemeSuggestion {
  songId: number
  title: string
  hymnNumber: string | null
  author: string | null
  categoryName: string | null
  keyLine: string | null
  /** How close the two songs' words are, 0..1. */
  score: number
  /** Named themes both songs are on: keys of `songs:sameTheme.themes`. */
  themes: string[]
  /** The distinctive words both hold, as the opened song writes them. */
  sharedWords: string[]
}

export interface SongVersionSuggestion {
  songId: number
  title: string
  hymnNumber: string | null
  author: string | null
  categoryName: string | null
  /** The song's musical key ("gama melodie"), free-text. */
  keyLine: string | null
  /** Blended title-similarity + FTS rank, 0..1. */
  score: number
  reason: 'title' | 'lyrics' | 'mixed'
}
