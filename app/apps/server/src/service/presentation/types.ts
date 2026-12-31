import type { ShownCountdown } from '../countdown/types'
import type { DeckSlide } from '../slides-deck/types'
import type { SlideStyleOverride } from '../songs/types'

/**
 * Display open mode - browser tab or native Tauri window
 */
export type DisplayOpenMode = 'browser' | 'native'

/**
 * Presentation state record from database
 */
export interface PresentationStateRecord {
  id: number
  current_song_slide_id: number | null
  last_song_slide_id: number | null
  is_presenting: number
  is_hidden: number
  temporary_content: string | null
  slide_highlights: string | null
  updated_at: number
}

/**
 * Presentation state API format
 */
export interface PresentationState {
  currentSongSlideId: number | null
  lastSongSlideId: number | null
  isPresenting: boolean
  isHidden: boolean
  temporaryContent: TemporaryContent | null
  slideHighlights: TextStyleRange[]
  updatedAt: number
  /**
   * Screens showing a live link's QR code instead of their content, with the
   * link, by screen id (shareQr.ts).
   */
  shareQr?: Record<string, string>
}

/**
 * Input for updating presentation state
 */
export interface UpdatePresentationStateInput {
  currentSongSlideId?: number | null
  lastSongSlideId?: number | null
  isPresenting?: boolean
  isHidden?: boolean
  temporaryContent?: TemporaryContent | null
  slideHighlights?: TextStyleRange[] | null
}

// ============================================================================
// SLIDE HIGHLIGHT TYPES (for live text styling)
// ============================================================================

/**
 * Text style range for inline highlighting
 */
export interface TextStyleRange {
  id: string // UUID for removal
  start: number // Character offset start
  end: number // Character offset end
  highlight?: string // Hex color (e.g., '#FFFF00')
  bold?: boolean
  underline?: boolean
  /** The line's colour, e.g. `#FF3B30`; unset, it has the text's */
  underlineColor?: string
}

// ============================================================================
// TEMPORARY CONTENT TYPES (for instant display)
// ============================================================================

/** The Bible topic passage a verse was presented from (T-902). */
export interface TopicVerseSource {
  topicId: number
  /** The passage's reference, by book code */
  passage: {
    book: string
    chapter: number
    startVerse: number
    endVerse: number
  }
}

/**
 * Temporary Bible content for instant display
 */
export interface TemporaryBibleContent {
  verseId: number
  reference: string
  text: string
  translationAbbreviation: string
  bookName: string
  // Navigation context
  translationId: number
  bookId: number
  bookCode: string
  chapter: number
  currentVerseIndex: number // 0-based index in chapter
  // Secondary version (optional)
  secondaryText?: string
  secondaryBookName?: string
  secondaryTranslationAbbreviation?: string
  /**
   * The template screens that follow presentations draw it with: for a topic
   * verse, its passage's or its topic's, set by the server.
   */
  templateId?: number | null
  /** The topic passage it was presented from; the verses stepped to keep it. */
  topic?: TopicVerseSource
}

/**
 * Temporary slide for song display
 */
export interface TemporarySongSlide {
  id: number
  content: string
  chords?: ChordMapping[] | null
  sortOrder: number
  /** Per-slide text styling; null when the screen defaults apply. */
  styleOverrides?: SlideStyleOverride | null
}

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
 * Preview of next item in a schedule (used for next slide section)
 */
export interface NextItemPreview {
  contentType: ContentType
  preview: string
  /** Type-specific label (e.g., "Cântare:", "Versete Tineri:", "Anunț:", "Pasaj Biblic:") */
  label?: string
  /** Title for content that has one (e.g., song title) */
  title?: string
}

/**
 * Temporary song content for instant display
 */
export interface TemporarySongContent {
  songId: number
  /** The song on every device and after a restore, where its id may differ. */
  songUuid?: string | null
  /** When it was last saved, in seconds: which of two devices' words are newer. */
  songUpdatedAt?: number
  title: string
  /** The title without its leading number: "La masa Ta noi azi venim" */
  displayTitle?: string
  /** The songbook's initials and the song's number: "PDC 19" */
  titleNumber?: string
  keyLine?: string | null // Musical key (e.g., "C Major", "Am")
  /**
   * The song's own background, shown instead of the screen's background while
   * the song is live. Null/absent = use the screen's configured background.
   */
  background?: ScreenBackgroundConfig | null
  slides: TemporarySongSlide[]
  currentSlideIndex: number // 0-based index
  nextItemPreview?: NextItemPreview // Preview of next schedule item (when at last slide)
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
  /** Who presented the song: their chord version pick is what screens show. */
  presenterUserId?: number
  /**
   * The chord version on screen; null/absent = the song's default chords, -1 =
   * one picked on another device (CHORDS_FROM_ELSEWHERE).
   */
  chordVersionId?: number | null
}

/**
 * Temporary announcement content for instant display
 */
export interface TemporaryAnnouncementContent {
  content: string // HTML content
  nextItemPreview?: NextItemPreview // Preview of next schedule item
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/**
 * Verse entry for Bible passage
 */
export interface BiblePassageVerse {
  verseId: number
  verse: number
  text: string
}

/**
 * Temporary Bible passage content for instant display
 */
export interface TemporaryBiblePassageContent {
  translationId: number
  translationAbbreviation: string
  bookId?: number
  bookCode: string
  bookName: string
  startChapter: number
  startVerse: number
  endChapter: number
  endVerse: number
  verses: BiblePassageVerse[]
  currentVerseIndex: number // 0-based index in verses array
  // Secondary version (optional)
  secondaryTranslationId?: number
  secondaryTranslationAbbreviation?: string
  secondaryBookName?: string
  secondaryVerses?: BiblePassageVerse[]
  nextItemPreview?: NextItemPreview // Preview of next schedule item (when at last verse)
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/**
 * Versete tineri entry
 */
export interface VerseteTineriEntry {
  id: number
  personName: string
  reference: string
  bookCode: string
  bookName: string
  startChapter: number
  startVerse: number
  endChapter: number
  endVerse: number
  text: string
  sortOrder: number
  /** Its own slide template (a topic passage's); unset: the slide's. */
  templateId?: number | null
}

/**
 * Temporary versete tineri content for instant display
 */
export interface TemporaryVerseteTineriContent {
  entries: VerseteTineriEntry[]
  currentEntryIndex: number // 0-based index in entries array
  /**
   * Plays the entries in a loop: each stays up for its reading time, then the
   * next one shows, and the last one wraps to the first (verse-loop.ts).
   */
  loop?: boolean
  /**
   * Advances by itself after each entry's reading time like `loop`, but stops
   * on the last entry instead of wrapping (verse-loop.ts).
   */
  autoAdvance?: boolean
  /** The list that started this slideshow, e.g. `bookmarks` or `topic:12` */
  slideshow?: string
  nextItemPreview?: NextItemPreview // Preview of next schedule item (when at last entry)
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/**
 * The timer of a playing verse slideshow (verse-loop.ts): the verse it times
 * and how long it has left, so the operator sees when the next one goes up.
 */
export interface VerseLoopTimer {
  /** The list that started the slideshow (`TemporaryVerseteTineriContent`). */
  slideshow: string | null
  entryIndex: number
  /** The verse's whole reading time at the current speed. */
  durationMs: number
  /** Time left before the next verse goes up, as of sending. */
  remainingMs: number
}

/**
 * Temporary scene content for instant display (shows empty slide)
 */
export interface TemporarySceneContent {
  /** Empty for a presentation's blank screen (isBlankScreen). */
  obsSceneName: string
  nextItemPreview?: NextItemPreview // Preview of next schedule item
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/**
 * Temporary screen share content: the frames come from the screen-share
 * service (POST /api/screen-share/frame, GET /api/screen-share/stream.mjpg)
 */
export interface TemporaryScreenShareContent {
  /** When the share started: a new share opens a new stream on the screens */
  startedAt: number
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/**
 * Union type for temporary content
 */
export type TemporaryContent = (
  | { type: 'bible'; data: TemporaryBibleContent }
  | { type: 'song'; data: TemporarySongContent }
  | { type: 'announcement'; data: TemporaryAnnouncementContent }
  | { type: 'bible_passage'; data: TemporaryBiblePassageContent }
  | { type: 'versete_tineri'; data: TemporaryVerseteTineriContent }
  | { type: 'scene'; data: TemporarySceneContent }
  | { type: 'screen_share'; data: TemporaryScreenShareContent }
  | { type: 'web_page'; data: TemporaryWebPageContent }
  | { type: 'video'; data: TemporaryVideoContent }
  | { type: 'image'; data: TemporaryImageContent }
  | { type: 'deck_slide'; data: TemporaryDeckSlideContent }
) & {
  /**
   * The looping video a presentation shows behind its steps after a video
   * item set as their background (main and kiosk screens); absent otherwise.
   */
  presentationBackground?: PresentationBackground | null
  /**
   * The countdown shown with it (service/countdown): over an announcement
   * slide without words it is a slide of its own; null or absent for none.
   */
  countdown?: ShownCountdown | null
}

/** A presentation's background video (`/api/media/backgrounds/<id>`). */
export interface PresentationBackground {
  url: string
}

/**
 * A presentation's video item, played full screen on the displays
 */
export interface TemporaryVideoContent {
  /** The gallery video's id and URL (`/api/media/backgrounds/<id>`) */
  mediaId: string
  url: string
  nextItemPreview?: NextItemPreview
  scheduleId?: number
  scheduleItemIndex?: number // Index in flatItems for navigation
  /** Plays again from the start when it ends, until the step changes. */
  loop?: boolean
  /** When it was put up (epoch ms): a screen opened later starts it there. */
  startedAt?: number
}

export type PresentTemporaryVideoInput = Omit<
  TemporaryVideoContent,
  'startedAt'
>

/** A gallery image, shown full screen on the displays (fit, on black). */
export interface TemporaryImageContent {
  /** The gallery image's id and URL (`/api/media/backgrounds/<id>`) */
  mediaId: string
  url: string
}

/**
 * One slide of a presentation's Slides item (service/slides-deck), with its
 * click groups up to `buildIndex` played: only that slide travels, drawn on
 * the deck's design size.
 */
export interface TemporaryDeckSlideContent {
  itemId: number
  /** The deck's design size. */
  width: number
  height: number
  slide: DeckSlide
  slideIndex: number
  slideCount: number
  /** 0: the slide as it comes in; each Down plays one more click group. */
  buildIndex: number
  nextItemPreview?: NextItemPreview
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

export type PresentTemporaryDeckSlideInput = TemporaryDeckSlideContent

/**
 * Input for presenting a temporary Bible verse
 */
export interface PresentTemporaryBibleInput {
  verseId: number
  reference: string
  text: string
  translationAbbreviation: string
  bookName: string
  translationId: number
  bookId: number
  bookCode: string
  chapter: number
  currentVerseIndex: number
  // Secondary version (optional)
  secondaryText?: string
  secondaryBookName?: string
  secondaryTranslationAbbreviation?: string
  /** The topic passage it is presented from: drawn with its template. */
  topic?: TopicVerseSource
}

/**
 * Input for presenting a temporary song
 */
export interface PresentTemporarySongInput {
  songId: number
  slideIndex?: number // Optional: start from specific slide (0-based)
  nextItemPreview?: NextItemPreview // Preview of next schedule item (for schedule presentations)
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
  /** The signed-in user presenting it, whose chord version pick it shows. */
  presenterUserId?: number
}

/**
 * Input for navigating within temporary content
 */
export interface NavigateTemporaryInput {
  direction: 'next' | 'prev'
  requestTimestamp: number
}

/**
 * Input for presenting an announcement
 */
export interface PresentTemporaryAnnouncementInput {
  content: string // HTML content
  nextItemPreview?: NextItemPreview // Preview of next schedule item (for schedule presentations)
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/**
 * Input for presenting a Bible passage
 */
export interface PresentTemporaryBiblePassageInput {
  translationId: number
  translationAbbreviation: string
  bookId?: number
  bookCode: string
  bookName: string
  startChapter: number
  startVerse: number
  endChapter: number
  endVerse: number
  verses: BiblePassageVerse[]
  currentVerseIndex?: number // Optional: start from specific verse (0-based)
  // Secondary version (optional)
  secondaryTranslationId?: number
  secondaryTranslationAbbreviation?: string
  secondaryBookName?: string
  secondaryVerses?: BiblePassageVerse[]
  nextItemPreview?: NextItemPreview // Preview of next schedule item (for schedule presentations)
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/**
 * Input for presenting versete tineri
 */
export interface PresentTemporaryVerseteTineriInput {
  entries: VerseteTineriEntry[]
  currentEntryIndex?: number // Optional: start from specific entry (0-based)
  loop?: boolean // Advance by itself and wrap around (see TemporaryVerseteTineriContent)
  autoAdvance?: boolean // Advance by itself, stop on the last entry
  slideshow?: string // The list that started it (bookmarks, topic:<id>)
  nextItemPreview?: NextItemPreview // Preview of next schedule item (for schedule presentations)
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/**
 * Input for presenting a scene (shows empty slide)
 */
export interface PresentTemporarySceneInput {
  obsSceneName: string
  nextItemPreview?: NextItemPreview // Preview of next schedule item (for schedule presentations)
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/**
 * Input for presenting a screen share
 */
export interface PresentTemporaryScreenShareInput {
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/**
 * Result of a database operation
 */
export interface OperationResult {
  success: boolean
  error?: string
}

// ============================================================================
// NEW SCREEN TYPES (replaces Display system)
// ============================================================================

/**
 * Screen types
 */
export type ScreenType = 'primary' | 'stage' | 'livestream' | 'kiosk'

/**
 * Content types that can be rendered on screens
 */
/**
 * A web page, drawn by the desktop app in the projector window; the other
 * screens show its live picture (GET /api/web-pages/:pageId/stream).
 */
export interface TemporaryWebPageContent {
  pageId: string
  title: string
  /** When it went up: the screens open its picture anew. */
  startedAt: number
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

export type ContentType =
  | 'song'
  | 'song_first_slide'
  | 'song_last_slide'
  | 'bible'
  | 'bible_passage'
  | 'announcement'
  | 'versete_tineri'
  | 'empty'
  | 'screen_share'

/**
 * Screen API response format
 */
export interface Screen {
  id: number
  name: string
  type: ScreenType
  isActive: boolean
  openMode: DisplayOpenMode
  isFullscreen: boolean
  alwaysOnTop: boolean
  closeOnEscape: boolean
  isPreviewScreen: boolean
  /** Open this screen's window automatically when the app launches. */
  openOnStartup: boolean
  /** Draw a song's chords above its lyrics on this screen. */
  showChords: boolean
  /**
   * Names of the monitors this screen shows on, a window on each, as the OS
   * reports them. Empty: one window, wherever it opens.
   */
  monitorNames: string[]
  /** The slide template this screen draws with. */
  templateId: number
  /** A running presentation restyles this screen with its own template. */
  followsPresentation: boolean
  /** While one of these OBS scenes is live, the screen draws with its template. */
  sceneTemplates: Record<string, number>
  /** The design canvas, the clock and fallback background: its template's. */
  width: number
  height: number
  globalSettings: ScreenGlobalSettings
  sortOrder: number
  createdAt: number
  updatedAt: number
}

/**
 * Screen global settings (stored as JSON)
 */
export interface ScreenGlobalSettings {
  defaultBackground: ScreenBackgroundConfig
  clockEnabled: boolean
  clockConfig?: ClockElementConfig
}

/**
 * Screen background config
 */
export interface ScreenBackgroundConfig {
  type: 'transparent' | 'color' | 'image' | 'video'
  color?: string
  imageUrl?: string
  videoUrl?: string
  opacity: number
}

/**
 * Clock element config
 */
export interface ClockElementConfig {
  enabled: boolean
  constraints: Constraints
  size?: SizeWithUnits
  style: TextStyle
  format: '12h' | '24h'
  showSeconds: boolean
  hidden?: boolean
}

/**
 * Position unit - pixels or percentage
 */
export type PositionUnit = 'px' | '%'

/**
 * Single constraint for one edge (top, bottom, left, right)
 */
export interface Constraint {
  enabled: boolean
  value: number
  unit: PositionUnit
}

/**
 * Constraints for all four edges
 */
export interface Constraints {
  top: Constraint
  bottom: Constraint
  left: Constraint
  right: Constraint
}

/**
 * Size with independent units for width and height
 */
export interface SizeWithUnits {
  width: number
  widthUnit: PositionUnit
  height: number
  heightUnit: PositionUnit
}

/**
 * Line separator type for compressed lines
 */
export type LineSeparatorType = 'space' | 'dash' | 'pipe'

/**
 * Text style type
 */
export interface TextStyle {
  fontFamily: string
  maxFontSize: number
  minFontSize?: number
  autoScale: boolean
  color: string
  bold: boolean
  italic: boolean
  underline: boolean
  /** The line's colour, e.g. `#FF3B30`; unset, it has the text's */
  underlineColor?: string
  alignment: 'left' | 'center' | 'right'
  verticalAlignment: 'top' | 'middle' | 'bottom'
  lineHeight: number
  shadow?: boolean
  compressLines?: boolean
  lineSeparator?: LineSeparatorType
}

/**
 * Animation config
 */
export interface AnimationConfig {
  type: string
  duration: number
  delay: number
  easing: string
}

/**
 * Text element config
 */
export interface TextElementConfig {
  constraints: Constraints
  size: SizeWithUnits
  style: TextStyle
  padding: number
  animationIn: AnimationConfig
  animationOut: AnimationConfig
  slideTransitionIn?: AnimationConfig
  slideTransitionOut?: AnimationConfig
  hidden?: boolean
}

/**
 * Screen content config API format (generic for all content types)
 */
export interface ScreenContentConfig {
  id: number
  screenId: number
  contentType: ContentType
  config: Record<string, unknown>
  createdAt: number
  updatedAt: number
}

/**
 * Screen with all configurations loaded
 */
/** A screen with its template's layouts: what it draws each slide kind with. */
export interface ScreenWithConfigs extends Screen {
  contentConfigs: Record<ContentType, Record<string, unknown>>
  nextSlideConfig: NextSlideSectionConfig
}

/**
 * Next slide section config (for stage screens)
 */
export interface NextSlideSectionConfig {
  enabled: boolean
  constraints: Constraints
  size: SizeWithUnits
  labelText: string
  labelStyle: TextStyle
  contentStyle: TextStyle
  background: ScreenBackgroundConfig
  animationIn?: AnimationConfig
  animationOut?: AnimationConfig
  hidden?: boolean
}

/**
 * Input for creating/updating a screen
 */
export interface UpsertScreenInput {
  id?: number
  name: string
  type: ScreenType
  isActive?: boolean
  openMode?: DisplayOpenMode
  isFullscreen?: boolean
  alwaysOnTop?: boolean
  closeOnEscape?: boolean
  isPreviewScreen?: boolean
  openOnStartup?: boolean
  /** Chords above the lyrics of songs on this screen. */
  showChords?: boolean
  /** Monitors to show on, a window on each; empty opens one wherever it lands. */
  monitorNames?: string[]
  /** Draw with this template (slide_templates.id). */
  templateId?: number
  followsPresentation?: boolean
  /** Written to the screen's own template (copied first when bundled). */
  width?: number
  height?: number
  globalSettings?: ScreenGlobalSettings
  sortOrder?: number
}

/**
 * Input for updating content config
 */
export interface UpdateContentConfigInput {
  screenId: number
  contentType: ContentType
  config: Record<string, unknown>
}

/**
 * Input for updating next slide config
 */
export interface UpdateNextSlideConfigInput {
  screenId: number
  config: NextSlideSectionConfig
}
