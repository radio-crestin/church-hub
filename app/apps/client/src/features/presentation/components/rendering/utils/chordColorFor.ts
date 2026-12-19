/**
 * Gold, the musical key's colour (tokens.css `--ch-key`), in the shade that
 * reads on the slide's own background. A slide is drawn in its template's
 * colours whatever the app's theme, so the shade follows the lyrics colour:
 * light lyrics sit on a dark slide, dark lyrics on a light one.
 */
const KEY_ON_DARK = '#f0c040'
const KEY_ON_LIGHT = '#7d5c00'

/** Relative luminance (0-1) of a `#rgb` or `#rrggbb` colour, or null. */
function luminance(color: string): number | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())?.[1]
  if (!hex) return null
  const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex
  const [r, g, b] = [0, 2, 4].map((i) => {
    const channel = Number.parseInt(full.slice(i, i + 2), 16) / 255
    return channel <= 0.03928
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function chordColorFor(lyricsColor: string): string {
  const lum = luminance(lyricsColor)
  return lum !== null && lum < 0.4 ? KEY_ON_LIGHT : KEY_ON_DARK
}
