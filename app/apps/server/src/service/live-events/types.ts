import type { StreamSource } from '../livestream/stream-session'
import type { TemporaryContent } from '../presentation/types'

/**
 * Everything that happens live, by name: webhooks send them, the stream's
 * metadata/events.jsonl records them.
 */
export const LIVE_EVENT_NAMES = [
  'stream.started',
  'stream.stopped',
  'stream.failed',
  'song.shown',
  'song.slide_changed',
  'song.hidden',
  'bible.shown',
  'bible.verse_changed',
  'bible.hidden',
  'announcement.shown',
  'announcement.hidden',
  'media.shown',
  'media.hidden',
  'screen.blanked',
  'screen.unblanked',
  'presentation.cleared',
  'obs.scene_changed',
] as const

export type LiveEventName = (typeof LIVE_EVENT_NAMES)[number]

/** The version of the LiveEvent format webhooks and events.jsonl carry. */
export const LIVE_EVENT_VERSION = 1

/** What a content type is, for its events: `song.shown`, `bible.hidden`… */
export type LiveContentKind = 'song' | 'bible' | 'announcement' | 'media'

export interface LiveSong {
  id: number
  title: string
  /** The songbook's initials and number: "PDC 19". */
  number: string | null
  musicalKey: string | null
  /** The slide on screen (0-based) out of `slideCount`. */
  slideIndex: number
  slideCount: number
  slideText: string
}

export interface LiveVerse {
  number: number
  text: string
}

export interface LiveBible {
  /** "Ioan 3:16", "Psalmii 23:1-6". */
  reference: string
  translation: string
  book: string
  bookCode: string
  chapter: number
  /** The verses on screen; empty when they aren't known one by one. */
  verses: LiveVerse[]
  /** The second translation shown beside it, if any. */
  secondary: { translation: string; text: string } | null
  /** Versete tineri: who reads it. */
  reader: string | null
}

export interface LiveMedia {
  type: 'scene' | 'screen_share' | 'web_page' | 'video' | 'image' | 'deck_slide'
  url: string | null
  sceneName: string | null
  slideIndex: number | null
  slideCount: number | null
}

/** What the presentation holds, described for people and machines. */
export interface LiveContent {
  /** The presentation's content type; null when nothing is loaded. */
  type: TemporaryContent['type'] | null
  kind: LiveContentKind | null
  /** Same key: the same song, chapter, passage, announcement or media. */
  key: string | null
  /** The slide, verse or entry within it (0-based); null when it has none. */
  position: number | null
  /** On the screens now: presenting, not hidden, something loaded. */
  visible: boolean
  /** Its plain text (the one slide or verse shown); '' for media. */
  text: string
  song: LiveSong | null
  bible: LiveBible | null
  announcement: { text: string } | null
  media: LiveMedia | null
}

/** The livestream an event happened in; all null when none is running. */
export interface LiveStreamInfo {
  isLive: boolean
  sessionId: string | null
  /** The stream's folder, locally and in the S3 bucket. */
  folder: string | null
  source: StreamSource | null
  title: string | null
  youtubeUrl: string | null
  broadcastId: string | null
  hlsUrl: string | null
  /** ISO time of the stream's 0:00. */
  startedAt: string | null
  /** Ms since the stream's 0:00. */
  offsetMs: number | null
}

export interface LiveScreenInfo {
  isPresenting: boolean
  isHidden: boolean
  obsScene: string | null
}

/**
 * One event, as webhooks POST it and events.jsonl stores it (one per line).
 */
export interface LiveEvent {
  /**
   * The format's version (docs/webhooks.md): fields are only added within a
   * version; a removal or a change of meaning raises it.
   */
  version: typeof LIVE_EVENT_VERSION
  /** `evt_<uuid>`: the same event in every webhook and the JSONL. */
  id: string
  event: LiveEventName
  /** ISO time. */
  occurredAt: string
  stream: LiveStreamInfo
  content: LiveContent
  screen: LiveScreenInfo
  /** Event-specific extras: the content that left on `*.hidden`, an error… */
  data?: Record<string, unknown>
}
