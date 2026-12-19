const toRgb = (hex: string) =>
  [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))

const toHex = (rgb: number[]) =>
  `#${rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`

/** The colour of `value` on a scale of [value, #rrggbb] stops, blended between them and held at its ends. */
export function rampColor(stops: [number, string][], value: number): string {
  const first = stops[0]
  const last = stops[stops.length - 1]
  if (!first || !last) throw new Error('A colour scale needs stops')
  if (value <= first[0]) return first[1]
  const i = stops.findIndex(([at]) => value <= at)
  if (i < 0) return last[1]
  const [x0, c0] = stops[i - 1] as [number, string]
  const [x1, c1] = stops[i] as [number, string]
  const t = (value - x0) / (x1 - x0)
  const a = toRgb(c0)
  const b = toRgb(c1)
  return toHex(a.map((v, k) => v + ((b[k] ?? v) - v) * t))
}
