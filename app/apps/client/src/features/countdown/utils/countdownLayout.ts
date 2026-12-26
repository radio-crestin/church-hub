import { moveOffBox } from './moveOffBox'
import type { CountdownConfig } from '../types'

export interface Box {
  x: number
  y: number
  width: number
  height: number
}

export interface CountdownLayout {
  /** The whole countdown, with its plate. */
  box: Box
  padding: { x: number; y: number }
  /** The height of a digit and of the words' letters. */
  digits: number
  words: number
  wordsHeight: number
  gap: number
  align: 'left' | 'center' | 'right'
}

/** The width of 00:00 and 0:00:00, in heights of a digit, in a wide font. */
const DIGITS_WIDTH = { minutes: 3.2, hours: 4.4 }
const LETTER_WIDTH = 0.58
const WORDS_LINE = 1.25
/** The words' size: a part of the digits', but readable under small ones. */
const WORDS_OF_DIGITS = 0.2
const READABLE_WORDS = 4.5

/**
 * Where a countdown stands on a screen of this size: its digits as high as
 * chosen (narrower screens lower them to fit), its words above, at its place,
 * or right beside the screen's `clock` where it would cover it.
 */
export function countdownLayout(
  config: CountdownConfig,
  screen: { width: number; height: number },
  hasHours: boolean,
  clock: Box | undefined,
): CountdownLayout {
  const over = config.display === 'over'
  const margin = screen.height * 0.045
  const room = screen.width - 2 * margin
  const digitsWidth = hasHours ? DIGITS_WIDTH.hours : DIGITS_WIDTH.minutes
  const digits = Math.min(
    (config.size / 100) * screen.height,
    room / (digitsWidth + (over ? 0.84 : 0)),
  )
  const padding = over ? { x: digits * 0.42, y: digits * 0.24 } : { x: 0, y: 0 }

  const words = Math.max(
    digits * WORDS_OF_DIGITS,
    Math.min(digits * 0.45, (READABLE_WORDS / 100) * screen.height),
  )
  const wanted = config.title.trim().length * LETTER_WIDTH * words
  const widest = over ? Math.max(digits * digitsWidth, room * 0.3) : room
  const wordsWidth = Math.min(wanted, widest)
  // A line breaks between words, so it is rarely full.
  const lines = wanted > widest ? Math.ceil((wanted * 1.15) / widest) : 1
  const wordsHeight = wanted ? lines * words * WORDS_LINE : 0
  const gap = wanted ? digits * (over ? 0.1 : 0.12) : 0

  const width = Math.max(digits * digitsWidth, wordsWidth) + 2 * padding.x
  const height = digits * 1.05 + gap + wordsHeight + 2 * padding.y
  const { place } = config
  const align = place.endsWith('left')
    ? 'left'
    : place.endsWith('right')
      ? 'right'
      : 'center'
  const x = { left: margin, right: screen.width - margin - width }
  const y = { top: margin, bottom: screen.height - margin - height }
  const box = {
    x: align === 'center' ? (screen.width - width) / 2 : x[align],
    y: place.startsWith('top')
      ? y.top
      : place.startsWith('bottom')
        ? y.bottom
        : (screen.height - height) / 2,
    width,
    height,
  }
  const inside = {
    x: margin,
    y: margin,
    width: room,
    height: screen.height - 2 * margin,
  }
  return {
    box: clock ? moveOffBox(box, clock, margin / 3, inside) : box,
    padding,
    digits,
    words,
    wordsHeight,
    gap,
    align,
  }
}
