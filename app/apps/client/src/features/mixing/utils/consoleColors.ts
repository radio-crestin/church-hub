import type { MixerFamily } from '../types'

/** A scribble strip's colours as X32 and X Air name them, the inverted ones last. */
export const CONSOLE_COLORS = [
  'OFF',
  'RD',
  'GN',
  'YE',
  'BL',
  'MG',
  'CY',
  'WH',
] as const

/** A WING's, in its own order (1-18). */
const WING_COLORS = [
  'Indigo',
  'Blue',
  'Violet',
  'Teal',
  'Green',
  'Lime',
  'Yellow',
  'Brown',
  'Red',
  'Coral',
  'Magenta',
  'Purple',
  'Amber',
  'Sky',
  'Orange',
  'Mint',
  'Grey',
  'White',
] as const

/** Every colour token a strip takes: each colour, then each inverted (`RDi`); a WING has more, and none inverted. */
export const consoleColorTokens = (
  family: MixerFamily | undefined,
): readonly string[] =>
  family === 'wing'
    ? WING_COLORS
    : [...CONSOLE_COLORS, ...CONSOLE_COLORS.map((color) => `${color}i`)]

/** `RDi` as its colour (`RD`) and whether it is inverted. */
export function parseConsoleColor(token: string): {
  color: string
  inverted: boolean
} {
  const wing = WING_COLORS.find((c) => c === token)
  if (wing) return { color: wing, inverted: false }
  const inverted = token.endsWith('i')
  const base = inverted ? token.slice(0, -1) : token
  const color = CONSOLE_COLORS.find((c) => c === base) ?? 'OFF'
  return { color, inverted }
}
