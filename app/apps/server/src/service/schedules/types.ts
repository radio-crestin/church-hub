import type {
  ItemConfig,
  MediaItemType,
  ScheduleMusicSummary,
  ScheduleVideoPick,
} from '../schedule-items/types'
import type { TimingSource } from '../song-music'
import type { SongSlide } from '../songs'
import type { PlayedPart } from '../verse-timing'

/**
 * Schedule item types (same as queue)
 */
export type ScheduleItemType =
  | 'song'
  | 'slide'
  | 'bible_passage'
  | 'music'
  | 'video'
  | 'verses'
  /** A countdown to the service (service/countdown). */
  | 'countdown'
  | 'web_page'
  | 'slides'
  /** Another presentation, played in its place (`childScheduleId`). */
  | 'schedule'

/**
 * Slide template types for standalone slides (same as queue)
 */
export type SlideTemplate =
  | 'announcement'
  | 'versete_tineri'
  | 'scene'
  /** A blank screen: a step that shows nothing, its text in the item's note. */
  | 'blank'

/**
 * Bible passage verse (nested within bible_passage schedule items)
 */
export interface ScheduleBiblePassageVerse {
  id: number
  verseId: number
  reference: string
  text: string
  sortOrder: number
}

/**
 * Versete Tineri entry (nested within versete_tineri slides)
 */
export interface ScheduleVerseteTineriEntry {
  id: number
  personName: string
  translationId: number
  bookCode: string
  bookName: string
  reference: string
  text: string
  startChapter: number
  startVerse: number
  endChapter: number
  endVerse: number
  sortOrder: number
}

/**
 * Schedule record from database
 */
export interface ScheduleRecord {
  id: number
  title: string
  description: string | null
  created_at: number
  updated_at: number
}

/** What happens in OBS that can start or stop a presentation. */
export type AutomationTriggerEvent =
  | 'scene_selected'
  | 'stream_started'
  | 'stream_stopped'
  | 'recording_started'
  | 'recording_stopped'

export const AUTOMATION_TRIGGER_EVENTS: AutomationTriggerEvent[] = [
  'scene_selected',
  'stream_started',
  'stream_stopped',
  'recording_started',
  'recording_stopped',
]

/** A presentation's start or stop trigger. */
export interface AutomationTrigger {
  event: AutomationTriggerEvent
  /** The scene that fires it (`scene_selected` only); null otherwise. */
  sceneName: string | null
}

/** The days of the week, and from what time, a presentation starts by itself. */
export interface StartOnDays {
  /** 0 (Sunday) to 6 (Saturday); at least one. */
  days: number[]
  /** HH:MM, on this computer's clock. */
  from: string
}

/**
 * How a presentation runs by itself (see service/schedule-automation).
 */
export interface ScheduleAutomationSettings {
  /**
   * Seconds each slide stays up while it runs; null = manual. An item's own
   * `advanceSeconds` wins over it.
   */
  autoplaySeconds: number | null
  /** A slide with more text stays up longer, so it can be read. */
  autoplayByText: boolean
  /** Past the last step, start again from the first. */
  loop: boolean
  /** Music player volume (0-100) set when it starts; null = unchanged. */
  musicVolume: number | null
  /** Started by itself when Church Hub starts (one presentation at most). */
  startOnAppStart: boolean
  /**
   * Started by itself on these days, from this time (the computer turned on
   * later: right away); null = never. Stays on this computer.
   */
  startOnDays: StartOnDays | null
  /** Started by itself when this happens in OBS; null = never. */
  startTrigger: AutomationTrigger | null
  /** Stopped (and taken off the screens) when this happens; null = never. */
  stopTrigger: AutomationTrigger | null
}

/**
 * Schedule API response format
 */
export interface Schedule {
  id: number
  /** The church's identity for it, the same on every device (links use it). */
  uuid: string
  title: string
  description: string | null
  automation: ScheduleAutomationSettings
  /** The slide template for all its slides; null = each screen's own. */
  templateId: number | null
  itemCount: number
  songCount: number
  /** The presentations its `schedule` items play, for the cycle check. */
  childScheduleIds: number[]
  createdAt: number
  updatedAt: number
}

/** The presentation a `schedule` item plays, with its items (nested too). */
export interface ChildSchedule {
  id: number
  title: string
  items: ScheduleItem[]
}

/**
 * Schedule item record from database
 */
export interface ScheduleItemRecord {
  id: number
  schedule_id: number
  item_type: ScheduleItemType
  song_id: number | null
  slide_type: SlideTemplate | null
  slide_content: string | null
  bible_passage_reference: string | null
  bible_passage_translation: string | null
  obs_scene_name: string | null
  sort_order: number
  created_at: number
  updated_at: number
}

/**
 * Schedule item with song data joined
 */
export interface ScheduleItemWithSongRecord extends ScheduleItemRecord {
  song_title: string | null
  category_name: string | null
}

/**
 * A song item's MIDI file (service/midi-audio): played when the running
 * presentation reaches the item, each slide going up at its time.
 */
export interface ScheduleItemMidi {
  /** Content hash of the stored file. */
  hash: string
  fileName: string
  /** The tune plays again until the last slide, instead of once. */
  repeatsVerses: boolean
  /** What plays of the file, in order. */
  parts: PlayedPart[]
  /** The length of the music, all its parts played. */
  durationSeconds: number
  /** The second each slide starts at; null = split evenly. */
  verseTimes: number[] | null
  timesSource: TimingSource
}

/**
 * Schedule item API response format
 */
export interface ScheduleItem {
  id: number
  scheduleId: number
  itemType: ScheduleItemType
  // Song fields (present when itemType === 'song')
  songId: number | null
  song: {
    id: number
    title: string
    categoryName: string | null
    tagNames: string[]
  } | null
  slides: SongSlide[]
  keyLine: string | null
  // Manual "already sung" marker scoped to this schedule (song items only).
  isSung: boolean
  sungAt: number | null
  // Standalone slide fields (present when itemType === 'slide')
  slideType: SlideTemplate | null
  slideContent: string | null
  // Bible passage fields (present when itemType === 'bible_passage')
  biblePassageReference: string | null
  biblePassageTranslation: string | null
  biblePassageVerses: ScheduleBiblePassageVerse[]
  // Versete Tineri fields (present when itemType === 'slide' && slideType === 'versete_tineri')
  verseteTineriEntries: ScheduleVerseteTineriEntry[]
  // Scene fields (present when itemType === 'slide' && slideType === 'scene')
  obsSceneName: string | null
  /**
   * Words for those who edit or run the presentation, shown on no screen; what
   * a blank screen says in the list. Null for whoever only watches (notesFor).
   */
  note: string | null
  /** Seconds each slide of this item stays up when it runs by itself; null = the presentation's. */
  advanceSeconds: number | null
  /** This item's own slide template; null = the presentation's. */
  templateId: number | null
  /**
   * The settings of a music, video or verses item, or how many of a Versete
   * Biblice slide's passages it shows (service/schedule-items); null for the
   * others. Verses items carry their passages of this run in
   * `verseteTineriEntries`.
   */
  itemConfig: ItemConfig | null
  /**
   * Left out when the presentation is shown: a countdown while the church
   * keeps the countdown off (service/countdown/isCountdownOn).
   */
  skipped: boolean
  /**
   * Every passage of a Versete Biblice slide that shows only some of them at
   * random (its `itemConfig.count`), for its editor; null otherwise.
   */
  allVerseteTineriEntries: ScheduleVerseteTineriEntry[] | null
  /** A music item's tracks (itemType === 'music'). */
  music: ScheduleMusicSummary | null
  /** The video a video item shows this run; null when the gallery has none. */
  video: ScheduleVideoPick | null
  /** A MIDI file played with a song item while it runs, its slides following it. */
  midi: ScheduleItemMidi | null
  /** A `schedule` item's presentation id. */
  childScheduleId: number | null
  /**
   * A `schedule` item's presentation with its items; null for other items,
   * and where it would contain itself (old or synced data).
   */
  childSchedule: ChildSchedule | null
  // Common fields
  sortOrder: number
  createdAt: number
  updatedAt: number
}

/**
 * Schedule with items API response format
 */
export interface ScheduleWithItems extends Schedule {
  items: ScheduleItem[]
}

/**
 * Input for creating/updating a schedule
 */
export interface UpsertScheduleInput {
  id?: number
  title: string
  description?: string | null
  /** Only the settings given change; the others keep their value. */
  automation?: Partial<ScheduleAutomationSettings>
}

/** A run of verses inside one chapter, both ends included. */
export interface VerseSegment {
  startVerse: number
  endVerse: number
}

/**
 * Single entry for Versete Tineri input
 */
export interface VerseteTineriEntryInput {
  /**
   * Optional: a passage added straight from the Bible has nobody attached to
   * it. Stored as '' when absent.
   */
  personName?: string
  translationId: number
  bookCode: string
  bookName: string
  startChapter: number
  startVerse: number
  endChapter: number
  endVerse: number
  /**
   * A comma verse list with a gap ("Ioan 3:16-18,20"): the runs to read inside
   * startChapter, sorted. startVerse/endVerse hold the outer bounds.
   */
  verseSegments?: VerseSegment[]
}

/**
 * Input for adding an item to a schedule
 */
export interface AddToScheduleInput {
  scheduleId: number
  songId?: number
  slideType?: SlideTemplate
  slideContent?: string
  /** Its note, or a blank screen's text. */
  note?: string | null
  afterItemId?: number
  // Bible passage fields
  biblePassage?: {
    translationId: number
    translationAbbreviation: string
    bookCode: string
    bookName: string
    startChapter: number
    startVerse: number
    endChapter: number
    endVerse: number
    verseSegments?: VerseSegment[]
  }
  // Versete Tineri entries
  verseteTineriEntries?: VerseteTineriEntryInput[]
  // Scene fields
  obsSceneName?: string
  /** A music, video or verses item and its settings. */
  media?: { itemType: MediaItemType; itemConfig: unknown }
  /** A Slides item: its deck (service/slides-deck), checked before it is stored. */
  slides?: unknown
  /** A `schedule` item: the presentation it plays. Never one containing this one. */
  childScheduleId?: number
}

/**
 * Bible passage input for updates
 */
export interface BiblePassageInput {
  translationId: number
  translationAbbreviation: string
  bookCode: string
  bookName: string
  startChapter: number
  startVerse: number
  endChapter: number
  endVerse: number
  verseSegments?: VerseSegment[]
}

/**
 * Input for updating a slide or bible passage in a schedule
 */
export interface UpdateScheduleSlideInput {
  id: number
  // For slide updates
  slideType?: SlideTemplate
  slideContent?: string
  // Versete Tineri entries (for versete_tineri slides)
  verseteTineriEntries?: VerseteTineriEntryInput[]
  // For bible passage updates
  biblePassage?: BiblePassageInput
}

/**
 * Input for reordering schedule items
 */
export interface ReorderScheduleItemsInput {
  itemIds: number[]
}

/**
 * Schedule search result
 */
export interface ScheduleSearchResult {
  id: number
  title: string
  description: string | null
  itemCount: number
  matchedContent: string
}

/**
 * Result of a database operation
 */
export interface OperationResult {
  success: boolean
  error?: string
}
