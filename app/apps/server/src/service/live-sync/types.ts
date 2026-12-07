import type { TemporaryContent, TextStyleRange } from '../presentation/types'

/**
 * A song slide named the same way on every device: the song's sync uuid and
 * the slide's place in it (each device numbers its rows itself).
 */
export interface SlideRef {
  songUuid: string
  sortOrder: number
}

/** A Bible verse named by what every copy of a translation shares. */
export interface VerseRef {
  translation: string
  book: string
  chapter: number
  verse: number
}

/**
 * What the content's local ids were, by the names every device shares: the
 * receiving device finds its own ids from them (fromLiveState).
 */
export interface LiveRefs {
  songUuid?: string
  scheduleUuid?: string
  verse?: VerseRef
  /** A passage's second translation (its abbreviation). */
  secondaryTranslation?: string
  /** The Bible topic a verse or slideshow came from (its `key`). */
  topicKey?: string
}

/**
 * What the screens show, portable across the church's devices: the content
 * as presented (it carries its own words), with every local integer id
 * replaced by `refs`. Sent through the backend's /live routes.
 */
export interface LiveState {
  v: 1
  isPresenting: boolean
  isHidden: boolean
  temporaryContent: TemporaryContent | null
  slideHighlights: TextStyleRange[]
  currentSongSlide: SlideRef | null
  lastSongSlide: SlideRef | null
  refs: LiveRefs
}

/** The device that wrote a live state. */
export interface LiveWriter {
  deviceId: string
  isServer: boolean
  peerId: string | null
}

/** The church PC's hold on the live state: other devices only follow. */
export interface LiveLease {
  deviceId: string
  expiresAt: number
}

/** The backend's live state of the church (GET, the stream's hello). */
export interface LiveSnapshot {
  seq: number
  id: string | null
  state: LiveState | null
  writer: LiveWriter | null
  updatedAt: number | null
  lease: LiveLease | null
}

/** One change the backend accepted, as every device hears it. */
export interface LiveChange {
  seq: number
  id: string
  state: LiveState
  writer: LiveWriter
  updatedAt: number
}
