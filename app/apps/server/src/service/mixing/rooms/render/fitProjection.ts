import type { Box, Project } from './renderTypes'
import type { Vec3 } from '../types'

/** Room between the panel's edge and the drawing; the title takes TITLE more at the top. */
const PAD = 36
const TITLE = 20

/** Wraps a raw projection so the given points fill the panel, keeping the aspect ratio. */
export function fitProjection(raw: Project, points: Vec3[], box: Box): Project {
  const projected = points.map(raw)
  const xs = projected.map((p) => p.x)
  const ys = projected.map((p) => p.y)
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)]
  const scale = Math.min(
    (box.w - 2 * PAD) / (x1 - x0 || 1),
    (box.h - 2 * PAD - TITLE) / (y1 - y0 || 1),
  )
  const ox = box.x + (box.w - (x1 - x0) * scale) / 2
  const oy = box.y + TITLE + (box.h - TITLE - (y1 - y0) * scale) / 2
  return (p) => {
    const r = raw(p)
    return {
      x: ox + (r.x - x0) * scale,
      y: oy + (r.y - y0) * scale,
      depth: r.depth,
    }
  }
}
