/**
 * Percent-encoded text, decoded for the scrub (scrubSecrets.ts) so its rules
 * see `password=…` and encoded links. A decoded character that ends a value
 * (a space, `&`, `#`, a quote, …) becomes a private-use stand-in: part of a
 * value, as its escape was, so `?token=abc%26def` stays one value; neither
 * `\w` nor `\s`, so `\b` still works around it; and the rules that start or
 * end at such a character take its stand-in too (SPACE_STAND_INS, …).
 * restoreEscapes puts the escapes back. A text that already holds one of
 * these private-use characters gets an escape in its place.
 */

/** Every character `\s` matches, in JavaScript or Rust's rules (scrub.rs). */
const SPACES = '\t\n\v\f\r \u0085                 　﻿'
const MARKS = `&#"'<>,;`
const VALUE_ENDS = SPACES + MARKS
const FIRST = 0xe000

const inClass = (code: number) => `\\u${code.toString(16).padStart(4, '0')}`

export const standIn = (character: string) =>
  String.fromCharCode(FIRST + VALUE_ENDS.indexOf(character))

/** For a regex character class: the stand-ins of spaces, and of every value end. */
export const SPACE_STAND_INS = `${inClass(FIRST)}-${inClass(FIRST + SPACES.length - 1)}`
export const STAND_INS = `${inClass(FIRST)}-${inClass(FIRST + VALUE_ENDS.length - 1)}`

const VALUE_END = new RegExp(
  `[${[...VALUE_ENDS].map((c) => inClass(c.charCodeAt(0))).join('')}]`,
  'g',
)
const STAND_IN = new RegExp(`[${STAND_INS}]`, 'g')
const PERCENT_ENCODED = /(?:%[0-9A-Fa-f]{2})+/g
const UTF8 = new TextEncoder()

/** A character as percent escapes: `&` → `%26`. */
const escaped = (character: string) =>
  [...UTF8.encode(character)]
    .map((byte) => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`)
    .join('')

function decodeRun(run: string): string {
  try {
    return decodeURIComponent(run).replace(VALUE_END, standIn)
  } catch {
    return run
  }
}

/** Decoded, twice-encoded text too; what ends a value as its stand-in. */
export function decodePercents(text: string): string {
  let decoded = text
  for (let pass = 0; pass < 3; pass++) {
    const next = decoded.replace(PERCENT_ENCODED, decodeRun)
    if (next === decoded) break
    decoded = next
  }
  return decoded
}

/** Every stand-in back to its escape: `%20`, `%26`, `%22`, … */
export const restoreEscapes = (text: string) =>
  text.replace(STAND_IN, (character) =>
    escaped(VALUE_ENDS.charAt(character.charCodeAt(0) - FIRST)),
  )
