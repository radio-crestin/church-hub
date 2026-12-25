import type { UnitPlace } from './unitPlaces'
import type { TextEffectType } from '../../../types'

export type EffectUnit = 'line' | 'word' | 'letter'

/**
 * One way for a text to come in. Only what the browser's compositor draws on
 * its own (opacity, transform) may move, so an effect runs on the GPU and
 * stays smooth while the page is busy. A blur may not: Chromium draws a moving
 * one on the page's own thread, frame by frame. `blur` draws it once instead.
 */
export interface TextEffect {
  /** What moves on its own */
  unit: EffectUnit
  /** The part of the effect's time one unit takes; the rest spreads the units */
  share: number
  /** When a unit starts, 0 (with the first) to 1 (with the last); default: in reading order */
  startsAt?: (place: UnitPlace) => number
  frames: (place: UnitPlace) => Keyframe[]
  /** From each frame to the next, where the frame names none of its own */
  easing: string
  /** Where a unit turns or grows from; default: its middle */
  origin?: string
  /** Each word rises from behind the edge it stands on (MaskedWord) */
  masked?: boolean
  /** Each unit clears out of a blurred copy of itself, blurred this many em */
  blur?: number
  /** A soft light passes over the text with the units */
  beam?: boolean
}

/** Arrives quickly, settles softly: the slides' own entrance curve. */
const SETTLE = 'cubic-bezier(0.23, 1, 0.32, 1)'
const SOFT = 'cubic-bezier(0.33, 1, 0.68, 1)'

const HIDDEN = { opacity: 0 }
const SHOWN = { opacity: 1 }

/**
 * A number from 0 to 1 that looks random but is the same for the same unit, so
 * the preview and the projector play the same thing (golden-ratio sequence).
 */
const scatter = (index: number, seed: number) => (index * 0.618_034 + seed) % 1

/** The same from -1 to 1. */
const scatterAround = (index: number, seed: number) =>
  scatter(index, seed) * 2 - 1

export const TEXT_EFFECTS: Record<TextEffectType, TextEffect> = {
  'line-by-line': {
    unit: 'line',
    share: 0.6,
    easing: SETTLE,
    frames: () => [
      { ...HIDDEN, transform: 'translateY(0.38em)' },
      { ...SHOWN, transform: 'translateY(0)' },
    ],
  },
  'alternate-sides': {
    unit: 'line',
    share: 0.7,
    easing: SETTLE,
    frames: ({ index }) => [
      { ...HIDDEN, transform: `translateX(${index % 2 ? 3 : -3}em)` },
      { ...SHOWN, transform: 'translateX(0)' },
    ],
  },
  'zoom-lines': {
    unit: 'line',
    share: 0.6,
    easing: SETTLE,
    frames: () => [
      { ...HIDDEN, transform: 'scale(0.8)' },
      { ...SHOWN, transform: 'scale(1)' },
    ],
  },
  'stretch-lines': {
    unit: 'line',
    share: 0.7,
    easing: SETTLE,
    frames: () => [
      { ...HIDDEN, transform: 'scaleX(0.55)' },
      { ...SHOWN, transform: 'scaleX(1)' },
    ],
  },
  'word-by-word': {
    unit: 'word',
    share: 0.35,
    easing: 'ease-out',
    frames: () => [HIDDEN, SHOWN],
  },
  'focus-words': {
    unit: 'word',
    share: 0.5,
    easing: 'ease-in-out',
    blur: 0.16,
    frames: () => [HIDDEN, SHOWN],
  },
  // The text shows dimly, then a light passes and leaves it bright
  'light-sweep': {
    unit: 'word',
    share: 1,
    easing: 'linear',
    beam: true,
    frames: ({ across, down }) => {
      const at = 0.2 + (across * 0.85 + down * 0.15) * 0.45
      return [
        HIDDEN,
        { opacity: 0.32, offset: 0.2 },
        { opacity: 0.32, offset: at, easing: 'ease-in-out' },
        { opacity: 1, offset: at + 0.33 },
        SHOWN,
      ]
    },
  },
  'rise-from-line': {
    unit: 'word',
    share: 0.65,
    easing: SETTLE,
    masked: true,
    // Shown as soon as it moves: a word still behind its edge counts as hidden
    // when the next slide cuts the effect short
    frames: () => [
      { ...HIDDEN, transform: 'translateY(115%)' },
      { ...SHOWN, offset: 0.1 },
      { ...SHOWN, transform: 'translateY(0)' },
    ],
  },
  'pop-words': {
    unit: 'word',
    share: 0.45,
    easing: 'ease-out',
    frames: () => [
      { ...HIDDEN, transform: 'scale(0.5)' },
      { ...SHOWN, transform: 'scale(1.07)', offset: 0.6 },
      { ...SHOWN, transform: 'scale(1)' },
    ],
  },
  'bounce-words': {
    unit: 'word',
    share: 0.65,
    easing: 'linear',
    frames: () => [
      { ...HIDDEN, transform: 'translateY(-0.8em)', easing: 'ease-in' },
      {
        ...SHOWN,
        transform: 'translateY(0)',
        offset: 0.45,
        easing: 'ease-out',
      },
      {
        ...SHOWN,
        transform: 'translateY(-0.2em)',
        offset: 0.7,
        easing: 'ease-in',
      },
      { ...SHOWN, transform: 'translateY(0)' },
    ],
  },
  'swing-words': {
    unit: 'word',
    share: 0.7,
    easing: 'ease-in-out',
    origin: '50% -40%',
    frames: () => [
      { ...HIDDEN, transform: 'rotate(-16deg)' },
      { ...SHOWN, transform: 'rotate(8deg)', offset: 0.45 },
      { ...SHOWN, transform: 'rotate(-3deg)', offset: 0.75 },
      { ...SHOWN, transform: 'rotate(0)' },
    ],
  },
  'unfold-words': {
    unit: 'word',
    share: 0.55,
    easing: SETTLE,
    origin: '50% 0',
    frames: () => [
      { ...HIDDEN, transform: 'perspective(6em) rotateX(-88deg)' },
      { ...SHOWN, transform: 'perspective(6em) rotateX(0)' },
    ],
  },
  'letter-by-letter': {
    unit: 'letter',
    share: 0.25,
    easing: 'ease-out',
    frames: () => [HIDDEN, SHOWN],
  },
  'focus-letters': {
    unit: 'letter',
    share: 0.45,
    easing: 'ease-in-out',
    blur: 0.2,
    frames: () => [HIDDEN, SHOWN],
  },
  // Each line opens from its middle to both ends, like a curtain
  'open-center': {
    unit: 'letter',
    share: 0.25,
    easing: 'ease-out',
    startsAt: ({ across }) => Math.abs(across * 2 - 1),
    frames: () => [HIDDEN, SHOWN],
  },
  'letter-wave': {
    unit: 'letter',
    share: 0.55,
    easing: 'ease-in-out',
    startsAt: ({ across, down }) => across * 0.8 + down * 0.2,
    frames: () => [
      { ...HIDDEN, transform: 'translateY(0.4em)' },
      { ...SHOWN, transform: 'translateY(-0.14em)', offset: 0.6 },
      { ...SHOWN, transform: 'translateY(0)' },
    ],
  },
  'close-spacing': {
    unit: 'letter',
    share: 1,
    easing: SETTLE,
    frames: ({ fromMiddle }) => [
      { ...HIDDEN, transform: `translateX(${fromMiddle * 0.35}em)` },
      { ...SHOWN, transform: 'translateX(0)' },
    ],
  },
  'falling-letters': {
    unit: 'letter',
    share: 0.45,
    easing: SOFT,
    frames: ({ index }) => [
      {
        ...HIDDEN,
        transform: `translateY(-0.9em) rotate(${scatterAround(index, 0.3) * 14}deg)`,
      },
      { ...SHOWN, transform: 'translateY(0) rotate(0)' },
    ],
  },
  'scattered-letters': {
    unit: 'letter',
    share: 0.7,
    easing: SETTLE,
    startsAt: ({ index }) => scatter(index, 0),
    frames: ({ index }) => [
      {
        ...HIDDEN,
        transform: `translate(${scatterAround(index, 0.17) * 1.6}em, ${scatterAround(index * 7, 0.53) * 1.1}em) rotate(${scatterAround(index * 3, 0.71) * 40}deg)`,
      },
      { ...SHOWN, transform: 'translate(0, 0) rotate(0)' },
    ],
  },
}
