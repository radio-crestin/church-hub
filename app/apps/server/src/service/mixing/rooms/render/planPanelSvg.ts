import { fitProjection } from './fitProjection'
import { heightText } from './heightText'
import { labelSvg } from './labelSvg'
import { modelPointsSvg } from './modelPointsSvg'
import { panelTitleSvg } from './panelTitleSvg'
import {
  CEILING_EDGE,
  EDGE,
  KIND_COLOR,
  NAME_BLUE,
  OUTLINE,
} from './renderColors'
import type { Box, Scene } from './renderTypes'
import { surfaceColor } from './surfaceColor'
import { svgLine, svgPolygon } from './svg'
import { centroid } from './vector'

/** The plan, front wall at the top: a 1 m grid, ceiling pieces coloured and named with their height. */
export function planPanelSvg(scene: Scene, box: Box): string[] {
  const { surfaces, stats } = scene.geometry
  const project = fitProjection(
    (p) => ({ x: p.x, y: p.y, depth: 0 }),
    surfaces.flatMap((s) => s.points),
    box,
  )
  const { min, max } = stats.bounds
  const grid = { stroke: '#e2e8f0', 'stroke-width': 1 }
  const out: string[] = []
  for (let x = Math.ceil(min.x); x <= max.x; x++) {
    out.push(
      svgLine(
        project({ x, y: min.y, z: 0 }),
        project({ x, y: max.y, z: 0 }),
        grid,
      ),
    )
  }
  for (let y = Math.ceil(min.y); y <= max.y; y++) {
    out.push(
      svgLine(
        project({ x: min.x, y, z: 0 }),
        project({ x: max.x, y, z: 0 }),
        grid,
      ),
    )
  }
  const ceilings = surfaces.filter((s) => s.kind === 'ceiling')
  for (const s of ceilings) {
    out.push(
      svgPolygon(s.points.map(project), {
        fill: surfaceColor(s, scene.geometry),
        'fill-opacity': 0.7,
        stroke: CEILING_EDGE,
        'stroke-dasharray': '5 4',
      }),
    )
  }
  for (const s of surfaces.filter((s) => s.kind === 'extra')) {
    out.push(
      svgPolygon(s.points.map(project), {
        fill: KIND_COLOR.extra,
        'fill-opacity': 0.5,
      }),
    )
  }
  const floor = surfaces.find((s) => s.kind === 'floor')
  if (floor) {
    out.push(
      svgPolygon(floor.points.map(project), {
        fill: 'none',
        stroke: OUTLINE,
        'stroke-width': 3,
      }),
    )
  }
  for (const s of ceilings) {
    const c = project(centroid(s.points))
    out.push(labelSvg(`${s.name} ${heightText(s)}`, c.x, c.y, 12, NAME_BLUE))
  }
  for (const w of surfaces.filter((s) => s.kind === 'wall')) {
    const bottom = w.points.filter((p) => p.z < 0.01)
    if (bottom.length < 2) continue
    const c = project(centroid(bottom))
    out.push(
      labelSvg(
        w.name,
        c.x + w.normal.x * 34,
        c.y + w.normal.y * 14 + 4,
        11,
        EDGE,
      ),
    )
  }
  out.push(...modelPointsSvg(scene, (p) => project({ ...p, z: 0 })))
  out.push(panelTitleSvg(box, 'Plan (front wall at the top, 1 m grid)'))
  return out
}
