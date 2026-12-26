import type { ScreenBackgroundConfig } from '../presentation/types'

/**
 * Chord annotation mapping a word position to a chord name
 */
export interface ChordMapping {
  wordIndex: number
  chord: string
  /**
   * The letter of the word the chord starts on (its offset in the word, as
   * slideWords splits it); absent or 0: the word's first letter.
   */
  charIndex?: number
}

/**
 * Song category record from database
 */
export interface SongCategoryRecord {
  id: number
  name: string
  priority: number
  is_hidden: number
  created_at: number
  updated_at: number
}

/**
 * Song record from database
 */
export interface SongRecord {
  id: number
  title: string
  /** JSON array of the other names this song goes by, or null. */
  alternate_titles: string | null
  category_id: number | null
  song_group_id: number | null
  source_filename: string | null
  author: string | null
  copyright: string | null
  ccli: string | null
  tempo: string | null
  time_signature: string | null
  theme: string | null
  alt_theme: string | null
  hymn_number: string | null
  key_line: string | null
  presentation_order: string | null
  /** JSON `ScreenBackgroundConfig` overriding the screen background, or null. */
  background: string | null
  presentation_count: number
  last_presented_at: number | null
  last_manual_edit: number | null
  created_at: number
  updated_at: number
}

/**
 * Song slide record from database
 */
export interface SongSlideRecord {
  id: number
  song_id: number
  content: string
  chords: string | null // JSON string of ChordMapping[]
  sort_order: number
  label: string | null
  created_at: number
  updated_at: number
}

/**
 * Song category API response format
 */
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

/**
 * Song tag API response format
 *
 * Tags are an orthogonal classification axis to categories: a song has at
 * most one category but can have multiple tags (e.g. "youth", "men",
 * "sisters", "children"). Used for filtering / scheduling by audience.
 */
export interface SongTag {
  id: number
  name: string
  sortOrder: number
  songCount: number
  createdAt: number
  updatedAt: number
}

/**
 * Song API response format
 */
export interface Song {
  id: number
  /** The song's identity across the church's devices (cloud sync). */
  uuid: string
  title: string
  /**
   * Other names this song goes by — usually the title its source gave it,
   * kept when the import filed the song under its first verse instead. They
   * are searched in the same band as the title.
   */
  alternateTitles: string[]
  categoryId: number | null
  /**
   * Group this song belongs to (null = standalone / its own canonical
   * version). Members of the same `songGroupId` are considered alternative
   * versions of the same underlying song.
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
  /**
   * Background shown behind this song's slides instead of the screen's own,
   * or null to use the screen's background.
   */
  background: ScreenBackgroundConfig | null
  presentationCount: number
  lastPresentedAt: number | null
  lastManualEdit: number | null
  createdAt: number
  updatedAt: number
  /**
   * Tag names attached to this song, in display order. Only populated by
   * endpoints that need it for list rendering (e.g. paginated browse); the
   * single-song paths leave it undefined to avoid the extra join.
   */
  tagNames?: string[]
}

/**
 * How one slide departs from the screen's default text style.
 *
 * Everything is optional and additive: an absent key means "follow the screen
 * settings", which is what a slide with no override does entirely. Character
 * offsets in `ranges` are counted over the slide's normalized plain text — the
 * same text the renderer lays out — so a range survives re-rendering as long as
 * the text is unchanged.
 */
export interface SlideStyleRange {
  start: number
  end: number
  bold?: boolean
  italic?: boolean
  underline?: boolean
  /** Multiplier applied to this run's font size. */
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

/**
 * Song slide API response format
 */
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

/**
 * Song with slides and category API response format
 */
export interface SongWithSlides extends Song {
  slides: SongSlide[]
  category: SongCategory | null
  tags: SongTag[]
}

/**
 * Input for creating/updating a song category
 */
export interface UpsertCategoryInput {
  id?: number
  name: string
  priority?: number
  /** 1 = hide the category (and its songs); 0 = show. */
  isHidden?: number
}

/**
 * Input for creating/updating a song tag
 */
export interface UpsertTagInput {
  id?: number
  name: string
  sortOrder?: number
}

/**
 * Input for reordering song tags
 */
export interface ReorderTagsInput {
  tagIds: number[]
}

/**
 * Slide input for bulk save
 */
export interface SlideInput {
  id?: number | string // Can be numeric (existing) or string (temp id for new)
  content: string
  chords?: ChordMapping[] | null
  sortOrder: number
  label?: string | null
  notes?: string | null
  styleOverrides?: SlideStyleOverride | null
}

/**
 * Input for creating/updating a song
 */
export interface UpsertSongInput {
  id?: number
  title: string
  /**
   * Other names this song goes by. A library imported with "use the first
   * verse as the title" files a song under its opening line, so the name the
   * source gave it is kept here and indexed alongside the title. Omitted
   * leaves the stored set untouched; an empty array clears it.
   */
  alternateTitles?: string[] | null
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
  /**
   * Background override for this song. An object sets it, null clears it
   * (back to the screen's background), omitted leaves the stored one alone.
   */
  background?: ScreenBackgroundConfig | null
  presentationCount?: number
  slides?: SlideInput[]
  /**
   * Tag memberships for this song. When omitted the existing assignments
   * are left untouched; when provided the set is replaced wholesale (empty
   * array clears all assignments).
   */
  tagIds?: number[]
  /** Whether this is a manual edit from the UI (sets last_manual_edit timestamp) */
  isManualEdit?: boolean
}

/**
 * Input for creating/updating a song slide
 */
export interface UpsertSongSlideInput {
  id?: number
  songId: number
  content: string
  chords?: ChordMapping[] | null
  sortOrder?: number
  label?: string | null
  notes?: string | null
  styleOverrides?: SlideStyleOverride | null
}

/**
 * Input for reordering song slides
 */
export interface ReorderSongSlidesInput {
  slideIds: number[]
}

/**
 * Input for reordering song categories
 */
export interface ReorderCategoriesInput {
  categoryIds: number[]
}

/**
 * Search result item
 */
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

/**
 * Result of a database operation
 */
export interface OperationResult {
  success: boolean
  error?: string
  id?: number
}

/**
 * Input for batch importing songs
 */
export interface BatchImportSongInput {
  title: string
  /**
   * Other names this song goes by — most often the title the source file gave
   * it, when the import filed the song under its first verse instead.
   */
  alternateTitles?: string[] | null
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
  /** The song source it comes from and its id there (a new song only). */
  sourceId?: string | null
  sourceSongId?: string | null
  /** Tags a new song gets, by name; one the library lacks is created. */
  tagNames?: string[]
  slides?: Array<{
    content: string
    sortOrder: number
    label?: string | null
  }>
}

/**
 * Result of batch import operation
 */
export interface BatchImportResult {
  successCount: number
  failedCount: number
  skippedCount: number
  songIds: number[]
  errors: string[]
}

/**
 * One external (not-yet-imported) song the song-discovery flow asks the
 * library about. `lyrics` is the joined slide text — enough to drive the
 * FTS/Jaccard similarity pass without shipping the full slide structure.
 */
export interface DiscoveryCandidateInput {
  /** Client-assigned correlation id, echoed back in the result. */
  tempId: string
  title: string
  lyrics: string
  sourceFilename: string | null
  /** The song source it comes from and its id there, when it has one. */
  sourceId?: string
  sourceSongId?: string
  /** Its lyrics fingerprint (lyricsHash), matched against `content_hash`. */
  fingerprint?: string | null
}

/**
 * How an external candidate relates to the local library:
 *  - `exact-source`:   a song this source added (or was linked to) has its id.
 *  - `exact-lyrics`:   a song has the same lyrics fingerprint.
 *  - `exact-filename`: a song with the same `source_filename` already exists.
 *  - `exact-title`:    a song with the same normalized title already exists.
 *  - `similar`:        no exact match, but ≥1 fuzzy version match was found.
 *  - `new`:            nothing comparable in the library — safe to import.
 */
export type DiscoveryMatchVerdict =
  | 'exact-source'
  | 'exact-lyrics'
  | 'exact-filename'
  | 'exact-title'
  | 'similar'
  | 'new'

/** Per-candidate verdict returned by `matchCandidatesAgainstLibrary`. */
export interface DiscoveryMatchResult {
  tempId: string
  verdict: DiscoveryMatchVerdict
  /** The matched library song id for the exact-* verdicts. */
  exactSongId: number | null
  /** Fuzzy version matches (empty unless verdict is `similar`). */
  similar: SongVersionSuggestion[]
}

/**
 * A song group groups multiple `Song` rows that are versions of the same
 * underlying piece. Membership is non-destructive: every member keeps its
 * own row in `songs`; the group just records the relationship.
 */
export interface SongGroupRecord {
  id: number
  canonical_title: string
  primary_song_id: number | null
  created_at: number
  updated_at: number
}

export interface SongGroup {
  id: number
  canonicalTitle: string
  primarySongId: number | null
  memberSongIds: number[]
  createdAt: number
  updatedAt: number
}

/**
 * Compact view of a single member used in version pickers / lists.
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

export interface SongGroupWithMembers extends SongGroup {
  members: SongGroupMember[]
}

export interface UpsertSongGroupInput {
  canonicalTitle: string
  primarySongId?: number | null
  memberSongIds?: number[]
}

/**
 * A candidate that looks like a version of a given song, surfaced on the
 * song detail page. The user accepts it (links the two) or dismisses it.
 *
 *  - `score` is the underlying FTS rank normalized to 0-1.
 *  - `reason` is a coarse hint ("titlu", "versuri") shown in the UI so the
 *    operator understands *why* the candidate matched (helps trust).
 */
export interface SongVersionSuggestion extends SuggestedSong {
  reason: 'title' | 'lyrics' | 'mixed'
}

/** What a list of suggested songs shows for each one. */
export interface SuggestedSong {
  songId: number
  title: string
  hymnNumber: string | null
  author: string | null
  categoryName: string | null
  /** The song's musical key ("gama melodie"), free-text. */
  keyLine: string | null
  score: number
}

/**
 * A song on the same theme as a given one: a different song (never one of
 * its versions) whose words share the given song's distinctive ones.
 * `sharedWords` are those words, as the given song writes them, most
 * distinctive first: with `themes`, they tell the operator what the theme is.
 */
export interface SongThemeSuggestion extends SuggestedSong {
  /** The named themes both songs are on (see `themeLexicon`). */
  themes: string[]
  sharedWords: string[]
}
