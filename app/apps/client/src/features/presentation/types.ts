import type { ShownCountdown } from '~/features/countdown/types'
import type { DeckSlide } from '~/features/slides-deck/types'
import type { ChordMapping, SlideStyleOverride } from '~/features/songs/types'

/**
 * Display open mode - browser tab or native Tauri window
 */
export type DisplayOpenMode = 'browser' | 'native'

/**
 * Presentation state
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
   * link, by screen id.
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
  italic?: boolean
  underline?: boolean
  /** The line's colour, e.g. `#FF3B30`; unset, it has the text's */
  underlineColor?: string
  /** Multiplier applied to this run's font size (per-slide styling). */
  fontScale?: number
}

/**
 * Input for adding a new highlight (without ID - generated client-side)
 */
export interface AddHighlightInput {
  start: number
  end: number
  highlight?: string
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
  sortOrder: number
  /**
   * Chord annotations for the slide. The server already includes these on
   * presented temporary songs (see presentation-state); typing it here lets
   * the client build a faithful staged preview (Preview mode) with chords.
   */
  chords?: ChordMapping[] | null
  /** Per-slide text styling; null when the screen defaults apply. */
  styleOverrides?: SlideStyleOverride | null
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
  /** When it was last saved, in seconds. */
  songUpdatedAt?: number
  title: string
  /** The title without its leading number: "La masa Ta noi azi venim" */
  displayTitle?: string
  /** The songbook's initials and the song's number: "PDC 19" */
  titleNumber?: string
  keyLine?: string | null // Musical key (e.g., "C Major", "Am")
  slides: TemporarySongSlide[]
  currentSlideIndex: number // 0-based index
  /**
   * The song's own background, shown on primary and kiosk screens instead of
   * the screen's song background. Null/absent: the screen's background applies.
   */
  background?: ScreenBackgroundConfig | null
  nextItemPreview?: NextItemPreview // Preview of next schedule item (when at last slide)
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
  /** Who presented it: the screens show their chord version pick. */
  presenterUserId?: number
  /**
   * The chord version on screen; null/absent = the song's default chords, -1 =
   * one picked on another device, whose chords came with the slides.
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
  /** Advances by itself after each verse's reading time, and wraps around. */
  loop?: boolean
  /** Advances by itself like `loop`, but stops on the last verse. */
  autoAdvance?: boolean
  /** The list that started this slideshow: `bookmarks` or `topic:<id>` */
  slideshow?: string
  nextItemPreview?: NextItemPreview // Preview of next schedule item (when at last entry)
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/**
 * Temporary scene content for instant display (shows empty slide)
 */
export interface TemporarySceneContent {
  obsSceneName: string
  nextItemPreview?: NextItemPreview // Preview of next schedule item
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/**
 * Temporary screen share content: the frames come as an MJPEG stream from
 * /api/screen-share/stream.mjpg (or the GPU in a desktop projector window)
 */
export interface TemporaryScreenShareContent {
  /** When the share started: a new share opens a new stream */
  startedAt: number
  // Schedule context (for deep-linking back to schedule)
  scheduleId?: number
  /** The slide template screens that follow presentations draw it with. */
  templateId?: number | null
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/**
 * A web page: itself in the desktop app's projector window, its live picture
 * (/api/web-pages/:pageId/stream) on every other screen
 */
export interface TemporaryWebPageContent {
  pageId: string
  title: string
  /** When it went up: the screens open its picture anew */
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
   * The countdown shown with it (features/countdown): over an announcement
   * slide without words it is a slide of its own; absent or null for none.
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
  /** Plays again from the start when it ends, until the step changes. */
  loop?: boolean
  /** When it was put up (epoch ms): a screen opened later starts it there. */
  startedAt?: number
  nextItemPreview?: NextItemPreview
  scheduleId?: number
  scheduleItemIndex?: number // Index in flatItems for navigation
}

/** A gallery image, shown full screen on the displays (fit, on black). */
export interface TemporaryImageContent {
  /** The gallery image's id and URL (`/api/media/backgrounds/<id>`) */
  mediaId: string
  url: string
}

/**
 * One slide of a presentation's Slides item, with its click groups up to
 * `buildIndex` played (the server's TemporaryDeckSlideContent).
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
}

/**
 * Input for navigating within temporary content
 */
export interface NavigateTemporaryInput {
  direction: 'next' | 'prev'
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
  loop?: boolean // Advance by itself and wrap around
  autoAdvance?: boolean // Advance by itself, stop on the last verse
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

// ============================================================================
// SCREEN TYPES
// ============================================================================

/**
 * Screen types
 */
export type ScreenType = 'primary' | 'stage' | 'livestream' | 'kiosk'

/**
 * Content types that can be rendered on screens
 */
export type ContentType =
  | 'song'
  | 'song_first_slide'
  | 'song_last_slide'
  | 'bible'
  | 'bible_passage'
  | 'announcement'
  | 'versete_tineri'
  | 'screen_share'
  | 'empty'
  /** A Slides item's slide: drawn with its own design, no layout of a template. */
  | 'deck_slide'

/**
 * Position unit - pixels or percentage
 */
export type PositionUnit = 'px' | '%'

/**
 * Position definition
 */
export interface Position {
  x: number
  y: number
  unit: PositionUnit
}

/**
 * Size definition
 */
export interface Size {
  width: number
  height: number
  unit: PositionUnit
}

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
 * Text styling configuration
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
  alignment: 'left' | 'center' | 'right' | 'justify'
  verticalAlignment: 'top' | 'middle' | 'bottom'
  lineHeight: number
  shadow?: boolean
  compressLines?: boolean
  lineSeparator?: LineSeparatorType
  fitLineToWidth?: boolean
}

/**
 * How a text comes in piece by piece: its lines, words or letters each move on
 * their own (components/rendering/text-effects). Enter only; the duration is
 * the whole text's, whatever its length.
 */
export type TextEffectType =
  | 'line-by-line'
  | 'alternate-sides'
  | 'zoom-lines'
  | 'stretch-lines'
  | 'word-by-word'
  | 'focus-words'
  | 'light-sweep'
  | 'rise-from-line'
  | 'pop-words'
  | 'bounce-words'
  | 'swing-words'
  | 'unfold-words'
  | 'letter-by-letter'
  | 'focus-letters'
  | 'open-center'
  | 'letter-wave'
  | 'close-spacing'
  | 'falling-letters'
  | 'scattered-letters'

/**
 * Animation types
 */
export type AnimationType =
  | 'none'
  | 'fade'
  | 'slide-left'
  | 'slide-right'
  | 'slide-up'
  | 'slide-down'
  | 'zoom'
  | 'blur'
  /** The old slide moves up out of the way as the new one follows it. */
  | 'scroll'
  | TextEffectType
  /** Enter only: the words are typed in; its duration is the longest it may take. */
  | 'typewriter'

/**
 * Easing types
 */
export type EasingType =
  | 'linear'
  | 'ease'
  | 'ease-in'
  | 'ease-out'
  | 'ease-in-out'
  | `cubic-bezier(${number}, ${number}, ${number}, ${number})`

/**
 * Animation configuration
 */
export interface AnimationConfig {
  type: AnimationType
  duration: number // milliseconds
  delay: number // milliseconds
  easing: EasingType
}

/**
 * Extended background type (adds video support)
 */
export type ScreenBackgroundType = 'transparent' | 'color' | 'image' | 'video'

/**
 * Background configuration for screens
 */
export interface ScreenBackgroundConfig {
  type: ScreenBackgroundType
  color?: string
  imageUrl?: string
  videoUrl?: string
  opacity: number
}

/**
 * Text element configuration
 */
export interface TextElementConfig {
  constraints: Constraints
  size: SizeWithUnits
  style: TextStyle
  padding: number
  animationIn: AnimationConfig
  animationOut: AnimationConfig
  slideTransitionIn?: AnimationConfig // Animation for new content entering during slide change
  slideTransitionOut?: AnimationConfig // Animation for old content leaving during slide change
  hidden?: boolean
  /** Pinned in place: the editor won't move or resize it */
  locked?: boolean
}

/**
 * Clock element configuration
 */
export interface ClockElementConfig {
  enabled: boolean
  constraints: Constraints
  size?: SizeWithUnits
  style: TextStyle
  format: '12h' | '24h'
  showSeconds: boolean
  hidden?: boolean
  /** Pinned in place: the editor won't move or resize it */
  locked?: boolean
}

/** The size a screen is drawn at, in its page's pixels (useScreenSize). */
export interface ScreenSize {
  width: number
  height: number
}

/**
 * Reference text element configuration (for bible verses)
 */
export interface ReferenceTextConfig {
  constraints: Constraints
  size: SizeWithUnits
  style: TextStyle
  padding?: number
  animationIn: AnimationConfig
  animationOut: AnimationConfig
  slideTransitionIn?: AnimationConfig // Animation for new content entering during slide change
  slideTransitionOut?: AnimationConfig // Animation for old content leaving during slide change
  hidden?: boolean
  /** Pinned in place: the editor won't move or resize it */
  locked?: boolean
  /**
   * Custom label text. Used by the "Amin" element so the operator can replace
   * the default "Amin!" with their own text. Empty/undefined keeps the default
   * (or a standalone trailing "amin" line extracted from the slide).
   */
  text?: string
}

/**
 * Person label element configuration (for versete tineri)
 */
export interface PersonLabelConfig {
  constraints: Constraints
  size: SizeWithUnits
  style: TextStyle
  padding?: number
  animationIn: AnimationConfig
  animationOut: AnimationConfig
  slideTransitionIn?: AnimationConfig // Animation for new content entering during slide change
  slideTransitionOut?: AnimationConfig // Animation for old content leaving during slide change
  hidden?: boolean
  /** Pinned in place: the editor won't move or resize it */
  locked?: boolean
}

/**
 * Content type configuration - different for each content type
 * Clock is enabled per-content-type but uses shared global config for position/style
 */
/** The song-title element: a text element that may show the songbook and number. */
export interface SongTitleConfig extends ReferenceTextConfig {
  /** The songbook's initials and the song's number before the title ("PDC 19 · …"); off by default. */
  showNumber?: boolean
}

export interface SongContentConfig {
  background: ScreenBackgroundConfig
  mainText: TextElementConfig
  songKey?: ReferenceTextConfig // Song key ("gama") element, shown on the first slide
  amen?: ReferenceTextConfig // "Amin" element, shown on the last slide
  /** The song's title in a corner, on every slide (first and last too). */
  songTitle?: SongTitleConfig
  clockEnabled?: boolean // Per-slide-type enable, uses global clockConfig for position/style
  displayKeyLine?: boolean // Whether to display the song key line on the first slide (default: true)
  /**
   * Chord size as a share of the lyrics size (0.4–1, default 0.6). Whether a
   * screen shows chords at all is its own switch, Screen.showChords.
   */
  chordScale?: number
  /** How the chords are drawn; what it leaves unset follows the lyrics. */
  chordStyle?: ChordStyle
}

/**
 * A screen's chord look. Unset, the chords take the lyrics' font and shadow,
 * bold, in the key gold that reads on the slide.
 */
export interface ChordStyle {
  fontFamily?: string
  color?: string
  bold?: boolean
  italic?: boolean
  shadow?: boolean
  /** Room between a chord and its word, as a share of the lyrics size (0–0.5) */
  spacing?: number
}

/**
 * Layout for a song's FIRST slide only ("Cântec - Primul Slide"). Two separately
 * positionable elements — the song key (gama) and the slide lyrics (strofa) —
 * like the Bible reference/verse pair. Applies only to the first slide of a
 * song; every following slide uses {@link SongContentConfig}. Chord/keyline
 * display stay on the `song` config (single source), so they are not repeated
 * here.
 */
export interface SongFirstSlideContentConfig {
  background: ScreenBackgroundConfig
  mainText: TextElementConfig // the lyrics of the first slide ("strofa")
  songKey?: ReferenceTextConfig // the song key ("gama")
  clockEnabled?: boolean // Per-slide-type enable, uses global clockConfig for position/style
}

/**
 * Layout for a song's LAST slide only ("Cântec - Ultimul Slide"). Two separately
 * positionable elements — the slide lyrics (strofa) and the "Amin" — like the
 * Bible reference/verse pair. Applies only to the last slide of a song; every
 * preceding slide uses {@link SongContentConfig}. Chord display stays on the
 * `song` config (single source), so it is not repeated here.
 */
export interface SongLastSlideContentConfig {
  background: ScreenBackgroundConfig
  mainText: TextElementConfig // the lyrics of the last slide ("strofa")
  amen?: ReferenceTextConfig // the "Amin" element
  clockEnabled?: boolean // Per-slide-type enable, uses global clockConfig for position/style
}

export type ReferenceWrapperStyle = 'none' | 'parentheses' | 'brackets'

export interface BibleContentConfig {
  background: ScreenBackgroundConfig
  referenceText: ReferenceTextConfig
  contentText: TextElementConfig
  clockEnabled?: boolean // Per-slide-type enable, uses global clockConfig for position/style
  includeReferenceInContent?: boolean
  referenceWrapperStyle?: ReferenceWrapperStyle
}

export interface AnnouncementContentConfig {
  background: ScreenBackgroundConfig
  mainText: TextElementConfig
  clockEnabled?: boolean // Per-slide-type enable, uses global clockConfig for position/style
}

export interface VerseteTineriContentConfig {
  background: ScreenBackgroundConfig
  personLabel: PersonLabelConfig
  referenceText: ReferenceTextConfig
  contentText: TextElementConfig
  clockEnabled?: boolean // Per-slide-type enable, uses global clockConfig for position/style
}

export interface EmptyContentConfig {
  background: ScreenBackgroundConfig
  clockEnabled?: boolean // Per-slide-type enable, uses global clockConfig for position/style
}

/**
 * Video element configuration for screen share
 */
export interface VideoElementConfig {
  constraints: Constraints
  size: SizeWithUnits
  objectFit: 'contain' | 'cover' | 'fill'
}

/**
 * Screen share content config
 * The actual video stream is handled by WebRTC, this configures how it's displayed
 */
export interface ScreenShareContentConfig {
  background: ScreenBackgroundConfig
  videoElement: VideoElementConfig
  clockEnabled?: boolean // Per-slide-type enable, uses global clockConfig for position/style
}

/**
 * Union type for all content configs
 */
export type ContentTypeConfig =
  | SongContentConfig
  | SongFirstSlideContentConfig
  | SongLastSlideContentConfig
  | BibleContentConfig
  | AnnouncementContentConfig
  | VerseteTineriContentConfig
  | EmptyContentConfig
  | ScreenShareContentConfig

/**
 * Map content type to its config type
 */
export interface ContentConfigMap {
  song: SongContentConfig
  song_first_slide: SongFirstSlideContentConfig
  song_last_slide: SongLastSlideContentConfig
  bible: BibleContentConfig
  bible_passage: BibleContentConfig
  announcement: AnnouncementContentConfig
  versete_tineri: VerseteTineriContentConfig
  empty: EmptyContentConfig
  screen_share: ScreenShareContentConfig
  /** A deck slide brings its own design: templates have no layout for it. */
  deck_slide?: undefined
}

/**
 * Next slide section configuration (for stage screens)
 */
export interface NextSlideSectionConfig {
  enabled: boolean
  constraints: Constraints
  size: SizeWithUnits
  labelText: string // "Urmeaza:" or similar
  labelStyle: TextStyle
  contentStyle: TextStyle
  background: ScreenBackgroundConfig
  animationIn?: AnimationConfig
  animationOut?: AnimationConfig
  hidden?: boolean
  /** Pinned in place: the editor won't move or resize it */
  locked?: boolean
}

/**
 * Screen global settings
 */
export interface ScreenGlobalSettings {
  defaultBackground: ScreenBackgroundConfig
  clockConfig?: ClockElementConfig // Shared clock config (position, style, format) - enable is per-content-type
}

/**
 * Type alias for global settings (for component compatibility)
 */
export type GlobalSettings = ScreenGlobalSettings

/**
 * Screen entity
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
 * Screen content config entity (stored in DB)
 */
export interface ScreenContentConfigEntity {
  id: number
  screenId: number
  contentType: ContentType
  config: ContentTypeConfig
  createdAt: number
  updatedAt: number
}

/**
 * Screen with all configurations loaded
 */
export interface ScreenWithConfigs extends Screen {
  contentConfigs: {
    [K in keyof ContentConfigMap]: ContentConfigMap[K]
  }
  nextSlideConfig: NextSlideSectionConfig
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
  /** Draw with this template. */
  templateId?: number
  followsPresentation?: boolean
  /** Written to the screen's own template (copied first when bundled). */
  width?: number
  height?: number
  globalSettings?: ScreenGlobalSettings
  sortOrder?: number
}

/**
 * Input for updating a content config
 */
export interface UpdateContentConfigInput {
  screenId: number
  contentType: ContentType
  config: ContentTypeConfig
}

// ============================================================================
// TYPE ALIASES (for backwards compatibility and convenience)
// ============================================================================

/**
 * Alias for ClockElementConfig
 */
export type ClockConfig = ClockElementConfig

/**
 * Alias for ScreenBackgroundConfig
 */
export type BackgroundConfig = ScreenBackgroundConfig

/**
 * Alias for ContentConfigMap
 */
export type ContentConfigs = ContentConfigMap
