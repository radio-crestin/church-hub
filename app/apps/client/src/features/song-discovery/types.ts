import type { ParsedSong } from '~/features/song-import'
import type { SongMetadata } from '~/features/songs/components/SongDetailsSection'
import type { LocalSlide, SongVersionSuggestion } from '~/features/songs/types'

/**
 * One external song parsed from a source provider's catalog, before any
 * library comparison. `tempId` is a stable client-side correlation id used to
 * match the server's per-candidate verdict back to this item.
 */
export interface DiscoveryCandidate {
  tempId: string
  parsed: ParsedSong
  sourceFilename: string | null
}

/** Mirrors the server's `DiscoveryMatchVerdict`. */
export type DiscoveryMatchVerdict =
  | 'exact-source'
  | 'exact-lyrics'
  | 'exact-filename'
  | 'exact-title'
  | 'similar'
  | 'new'

/** Mirrors the server's `DiscoveryMatchResult` (POST /api/songs/discovery/match). */
export interface DiscoveryMatchResult {
  tempId: string
  verdict: DiscoveryMatchVerdict
  exactSongId: number | null
  similar: SongVersionSuggestion[]
}

/** Editable draft of a candidate — seeded from `parsed`, committed on import. */
export interface CandidateDraft {
  title: string
  categoryId: number | null
  slides: LocalSlide[]
  metadata: SongMetadata
}

/** A song the library lacks, in full: its lyrics, and the library's versions of it. */
export interface LackingSong {
  candidate: DiscoveryCandidate
  similar: SongVersionSuggestion[]
}

/** A song of a source the library lacks, as the list shows it. */
export interface LackingEntry {
  /** Unique across the sources. */
  tempId: string
  sourceId: string
  /** Its id in the source. */
  songId: string
  title: string
  hymnNumber: string | null
  /** The songbook the source has it in. */
  book: string | null
  theme: string | null
  /** 'similar': a version of a library song. */
  verdict: 'new' | 'similar'
  /** In full, when it is here already (an opened file's); else read when needed. */
  song?: LackingSong
}

/** A song the library lacks, with what the user chose for it. */
export interface StagingItem extends LackingEntry {
  /** What the user changed in it before the import, if anything. */
  draft: CandidateDraft | null
  /** Picked for the next import. */
  selected: boolean
}
