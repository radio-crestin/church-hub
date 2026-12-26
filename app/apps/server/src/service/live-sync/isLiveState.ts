import type { LiveState } from './types'

/**
 * Whether a live state another device sent has the shape the screens draw
 * from: every list the renderers walk is a list, every text a text, every
 * number a number. A state that isn't is dropped where it arrives (the
 * stream, the mesh), so one bad state can't break every follower's screens.
 * The backend checks a PUT the same way (churchhub-backend
 * src/live/parseLiveState.ts): keep the two in step.
 */
type Check = (value: unknown) => boolean

const MAX_ITEMS = 10_000

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const str: Check = (value) => typeof value === 'string'
const num: Check = (value) =>
  typeof value === 'number' && Number.isFinite(value)
const bool: Check = (value) => typeof value === 'boolean'
const optional =
  (check: Check): Check =>
  (value) =>
    value === undefined || value === null || check(value)
const list =
  (check: Check): Check =>
  (value) =>
    Array.isArray(value) && value.length <= MAX_ITEMS && value.every(check)
const shape =
  (fields: Record<string, Check>): Check =>
  (value) =>
    isObject(value) &&
    Object.entries(fields).every(([name, check]) => check(value[name]))

/** What every step of a program may carry. */
const step = {
  nextItemPreview: optional(shape({ preview: optional(str) })),
  scheduleItemIndex: optional(num),
}

const passageVerse = shape({ verse: num, text: str })

const CONTENT: Record<string, Check> = {
  bible: shape({
    ...step,
    text: str,
    reference: str,
    currentVerseIndex: num,
    secondaryText: optional(str),
  }),
  song: shape({
    ...step,
    title: optional(str),
    currentSlideIndex: num,
    slides: list(
      shape({
        content: str,
        sortOrder: num,
        chords: optional(list(isObject)),
      }),
    ),
  }),
  announcement: shape({ ...step, content: str }),
  bible_passage: shape({
    ...step,
    currentVerseIndex: num,
    verses: list(passageVerse),
    secondaryVerses: optional(list(passageVerse)),
  }),
  versete_tineri: shape({
    ...step,
    currentEntryIndex: num,
    entries: list(
      shape({ text: str, reference: str, personName: optional(str) }),
    ),
  }),
  scene: shape({ ...step, obsSceneName: str }),
  screen_share: shape({ ...step, startedAt: num }),
  video: shape({ ...step, url: str, mediaId: optional(str) }),
  image: shape({ url: str, mediaId: optional(str) }),
  deck_slide: shape({
    ...step,
    width: num,
    height: num,
    slideIndex: num,
    slideCount: num,
    buildIndex: num,
    slide: shape({ elements: list(isObject) }),
  }),
}

const background = optional(shape({ url: str }))

/** What the screens draw of a countdown (service/countdown). */
const countdown = optional(
  shape({
    endsAt: num,
    pausedMs: optional(num),
    config: shape({
      title: str,
      message: str,
      display: str,
      size: num,
      place: str,
      atZero: str,
    }),
  }),
)

function content(value: unknown): boolean {
  if (!isObject(value) || typeof value.type !== 'string') return false
  const data = Object.hasOwn(CONTENT, value.type) ? CONTENT[value.type] : null
  return (
    !!data &&
    data(value.data) &&
    background(value.presentationBackground) &&
    countdown(value.countdown)
  )
}

const slideRef = optional(shape({ songUuid: str, sortOrder: num }))

const liveState = shape({
  v: (value) => value === 1,
  isPresenting: bool,
  isHidden: bool,
  temporaryContent: optional(content),
  slideHighlights: list(
    shape({
      id: str,
      start: num,
      end: num,
      highlight: optional(str),
      bold: optional(bool),
      underline: optional(bool),
      underlineColor: optional(str),
    }),
  ),
  currentSongSlide: slideRef,
  lastSongSlide: slideRef,
  refs: shape({
    songUuid: optional(str),
    scheduleUuid: optional(str),
    verse: optional(
      shape({ translation: str, book: str, chapter: num, verse: num }),
    ),
    secondaryTranslation: optional(str),
    topicKey: optional(str),
  }),
})

export const isLiveState = (value: unknown): value is LiveState =>
  liveState(value)
