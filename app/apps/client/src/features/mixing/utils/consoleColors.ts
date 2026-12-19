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

/** Every colour token a strip takes: each colour, then each inverted (`RDi`). */
export const CONSOLE_COLOR_TOKENS = [
  ...CONSOLE_COLORS,
  ...CONSOLE_COLORS.map((color) => `${color}i`),
]

/** `RDi` as its colour (`RD`) and whether it is inverted. */
export function parseConsoleColor(token: string): {
  color: (typeof CONSOLE_COLORS)[number]
  inverted: boolean
} {
  const inverted = token.endsWith('i')
  const base = inverted ? token.slice(0, -1) : token
  const color = CONSOLE_COLORS.find((c) => c === base) ?? 'OFF'
  return { color, inverted }
}
