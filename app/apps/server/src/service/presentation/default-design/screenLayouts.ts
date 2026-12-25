import type { Box, TextSlot } from './designPrimitives'
import { factoryTransitions } from './factoryTransitions'
import type { ScreenType } from '../types'

/**
 * Where each element of the factory design sits on each screen type. One
 * shared margin per screen keeps every content type aligned to the same edges,
 * so switching from a song to a verse never makes the text jump sideways.
 */
export interface ScreenLayout {
  /** Transparent overlay (livestream) or solid black projection. */
  transparent: boolean
  /** Text shadow: keeps text readable over video and background images. */
  shadow: boolean
  lyrics: TextSlot
  /** Lyrics on the last slide, kept clear of the "Amin". */
  lastSlideLyrics: TextSlot
  songKey: TextSlot
  amen: TextSlot
  /** The song's title at the bottom, so the room remembers it (off by default). */
  songTitle: TextSlot
  reference: TextSlot
  scripture: TextSlot
  announcement: TextSlot
  personLabel: TextSlot
  youthReference: TextSlot
  youthScripture: TextSlot
  clock: TextSlot
  /** Clock shown with content: songs, verses, announcements. */
  clockWithContent: boolean
  /** Clock shown when nothing is presented. */
  clockWhenIdle: boolean
  /** How the text shows, hides and changes slides (factoryTransitions). */
  transitions: ReturnType<typeof factoryTransitions>
}

function box(top: number, right: number, bottom: number, left: number): Box {
  return { top, right, bottom, left }
}

/**
 * Main projection, 16:9: lyrics and scripture both left-aligned on the same
 * margin, easy on the eyes, scripture under a gold reference.
 */
const primary: ScreenLayout = {
  transitions: factoryTransitions('primary'),
  transparent: false,
  shadow: true,
  lyrics: { box: box(11, 6, 13, 6), maxFontSize: 110, alignment: 'left' },
  lastSlideLyrics: {
    box: box(11, 6, 13, 6),
    maxFontSize: 110,
    alignment: 'left',
  },
  songKey: { box: box(3, 50, 90, 6), maxFontSize: 52, alignment: 'left' },
  // Bottom-left, below the lyrics and clear of the Amin on the right.
  songTitle: { box: box(91.5, 56, 2.5, 3), maxFontSize: 38, alignment: 'left' },
  // Bottom-right, on the lyrics' right margin (the clock sits top-right).
  amen: { box: box(88, 6, 3, 6), maxFontSize: 52, alignment: 'right' },
  // Stops left of the clock, which sits top-right with the verse too.
  reference: { box: box(6, 26, 85, 6), maxFontSize: 64, alignment: 'left' },
  scripture: {
    box: box(17, 6, 8, 6),
    maxFontSize: 110,
    alignment: 'left',
    verticalAlignment: 'top',
  },
  announcement: {
    box: box(10, 8, 10, 8),
    maxFontSize: 100,
    alignment: 'center',
  },
  personLabel: { box: box(6, 50, 88, 6), maxFontSize: 48, alignment: 'left' },
  youthReference: {
    box: box(12, 6, 79, 6),
    maxFontSize: 64,
    alignment: 'left',
  },
  youthScripture: {
    box: box(23, 6, 8, 6),
    maxFontSize: 104,
    alignment: 'left',
    verticalAlignment: 'top',
  },
  clock: { box: box(3, 3, 89, 75), maxFontSize: 56, alignment: 'right' },
  clockWithContent: true,
  // The projector has always shown the time between items (T-138).
  clockWhenIdle: true,
}

/** The stage "Amin": bottom-right of the lyrics, above the next-slide strip. */
export const STAGE_AMEN: TextSlot = {
  box: box(68, 4, 23, 50),
  maxFontSize: 52,
  alignment: 'right',
  verticalAlignment: 'bottom',
}

/**
 * The stage's song title: bottom-left, beside the "Amin" and above the
 * next-slide strip. The lyrics end above it while it shows.
 */
export const STAGE_SONG_TITLE: TextSlot = {
  box: box(70, 52, 23, 4),
  maxFontSize: 40,
  alignment: 'left',
  verticalAlignment: 'bottom',
}

/**
 * Stage / confidence monitor: big left-aligned text read at a glance, a top
 * band for the clock and labels, and the bottom 22% left free for the
 * "next slide" strip when it is switched on.
 */
const stage: ScreenLayout = {
  transitions: factoryTransitions('stage'),
  transparent: false,
  shadow: false,
  lyrics: {
    box: box(13, 4, 24, 4),
    maxFontSize: 120,
    alignment: 'left',
    verticalAlignment: 'top',
  },
  // Kept clear of the "Amin" under it.
  lastSlideLyrics: {
    box: box(13, 4, 33, 4),
    maxFontSize: 120,
    alignment: 'left',
    verticalAlignment: 'top',
  },
  songKey: { box: box(3, 40, 89, 4), maxFontSize: 52, alignment: 'left' },
  songTitle: STAGE_SONG_TITLE,
  // Bottom-right, as on every screen, just above the next-slide strip.
  amen: STAGE_AMEN,
  reference: { box: box(3, 30, 89, 4), maxFontSize: 56, alignment: 'left' },
  scripture: {
    box: box(13, 4, 24, 4),
    maxFontSize: 100,
    alignment: 'left',
    verticalAlignment: 'top',
  },
  announcement: {
    box: box(13, 4, 24, 4),
    maxFontSize: 100,
    alignment: 'center',
  },
  personLabel: { box: box(3, 30, 89, 40), maxFontSize: 44, alignment: 'left' },
  youthReference: {
    box: box(3, 62, 89, 4),
    maxFontSize: 56,
    alignment: 'left',
  },
  youthScripture: {
    box: box(13, 4, 24, 4),
    maxFontSize: 100,
    alignment: 'left',
    verticalAlignment: 'top',
  },
  clock: { box: box(2, 3, 89, 70), maxFontSize: 72, alignment: 'right' },
  clockWithContent: true,
  clockWhenIdle: true,
}

/**
 * Livestream overlay (1080×420, transparent, keyed over the camera in OBS or
 * NDI): shadowed text, no song key — the stream audience reads the words, the
 * key is for the musicians in the room.
 */
const livestream: ScreenLayout = {
  transitions: factoryTransitions('livestream'),
  transparent: true,
  shadow: true,
  lyrics: { box: box(8, 5, 8, 5), maxFontSize: 64, alignment: 'left' },
  lastSlideLyrics: {
    box: box(8, 5, 8, 5),
    maxFontSize: 64,
    alignment: 'left',
  },
  songTitle: { box: box(87, 55, 5, 5), maxFontSize: 28, alignment: 'left' },
  songKey: {
    box: box(4, 50, 84, 5),
    maxFontSize: 28,
    alignment: 'left',
    hidden: true,
  },
  amen: {
    box: box(84, 5, 4, 5),
    maxFontSize: 30,
    alignment: 'right',
    hidden: true,
  },
  reference: { box: box(7, 5, 78, 5), maxFontSize: 34, alignment: 'left' },
  scripture: {
    box: box(25, 5, 7, 5),
    maxFontSize: 56,
    alignment: 'left',
    verticalAlignment: 'top',
  },
  announcement: { box: box(8, 5, 8, 5), maxFontSize: 60, alignment: 'center' },
  personLabel: { box: box(7, 5, 78, 50), maxFontSize: 28, alignment: 'right' },
  youthReference: {
    box: box(7, 50, 78, 5),
    maxFontSize: 34,
    alignment: 'left',
  },
  youthScripture: {
    box: box(25, 5, 7, 5),
    maxFontSize: 56,
    alignment: 'left',
    verticalAlignment: 'top',
  },
  clock: { box: box(4, 3, 80, 75), maxFontSize: 32, alignment: 'right' },
  clockWithContent: false,
  clockWhenIdle: false,
}

/**
 * Kiosk / lobby portrait display (1080×1920): large text, the clock in the
 * top-right corner, clear of the gama on the left and of the texts below it.
 */
const kiosk: ScreenLayout = {
  transitions: factoryTransitions('kiosk'),
  transparent: false,
  shadow: true,
  lyrics: { box: box(10, 7, 10, 7), maxFontSize: 96, alignment: 'left' },
  lastSlideLyrics: {
    box: box(10, 7, 10, 7),
    maxFontSize: 96,
    alignment: 'left',
  },
  songKey: { box: box(4, 40, 91, 7), maxFontSize: 60, alignment: 'left' },
  // Bottom edge, under the Amin.
  songTitle: { box: box(96, 7, 1, 7), maxFontSize: 36, alignment: 'center' },
  // Bottom-right, on the lyrics' right margin.
  amen: { box: box(91, 7, 4, 7), maxFontSize: 60, alignment: 'right' },
  reference: { box: box(8, 7, 86, 7), maxFontSize: 64, alignment: 'left' },
  scripture: {
    box: box(16, 7, 8, 7),
    maxFontSize: 88,
    alignment: 'left',
    verticalAlignment: 'top',
  },
  announcement: {
    box: box(10, 8, 10, 8),
    maxFontSize: 96,
    alignment: 'center',
  },
  personLabel: { box: box(6, 7, 90, 7), maxFontSize: 52, alignment: 'left' },
  youthReference: {
    box: box(10.5, 7, 83, 7),
    maxFontSize: 64,
    alignment: 'left',
  },
  youthScripture: {
    box: box(19, 7, 8, 7),
    maxFontSize: 84,
    alignment: 'left',
    verticalAlignment: 'top',
  },
  clock: { box: box(1.5, 7, 94.5, 62), maxFontSize: 56, alignment: 'right' },
  clockWithContent: true,
  clockWhenIdle: true,
}

export const SCREEN_LAYOUTS: Record<ScreenType, ScreenLayout> = {
  primary,
  stage,
  livestream,
  kiosk,
}
