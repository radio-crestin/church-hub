import { dot, unit } from './vector'
import type { Vec3 } from '../types'

/** Where the 3D view's sun shines from (room axes). */
const SUN = unit({ x: 3, y: 6, z: 10 })

/** #rrggbb or hsl(h, s%, l%) as [r, g, b]. */
function cssRgb(color: string): number[] {
  if (color.startsWith('#')) {
    return [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16))
  }
  const [h = 0, s = 0, l = 50] = (
    color.match(/[\d.]+/g) ?? ['0', '0', '50']
  ).map(Number)
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const channel = (n: number) => {
    const k = (n + h / 30) % 12
    return Math.round(
      255 * (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))),
    )
  }
  return [channel(0), channel(8), channel(4)]
}

/** A colour lit like the app's 3D view (ambient light and a sun) for a face with this normal. */
export function shade(color: string, normal: Vec3): string {
  const k = 0.8 + 0.2 * Math.abs(dot(normal, SUN))
  const [r, g, b] = cssRgb(color).map((c) => Math.min(255, Math.round(c * k)))
  return `rgb(${r}, ${g}, ${b})`
}
