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
import type { Box, Project, Scene } from './renderTypes'
import { svgLine, svgPolygon } from './svg'
import { centroid } from './vector'

/** The side section seen from the left wall (y across, z up): the ceiling's profile. */
export function sectionPanelSvg(scene: Scene, box: Box): string[] {
  const { surfaces, stats } = scene.geometry
  const toSide: Project = (p) => ({ x: p.y, y: -p.z, depth: p.x })
  const project = fitProjection(
    toSide,
    surfaces.flatMap((s) => s.points),
    box,
  )
  const out: string[] = []
  const sides = surfaces.filter(
    (s) =>
      (s.kind === 'wall' || s.kind === 'step') && Math.abs(s.normal.x) > 0.3,
  )
  for (const s of sides) {
    out.push(
      svgPolygon(s.points.map(project), {
        fill: KIND_COLOR.wall,
        'fill-opacity': 0.5,
      }),
    )
  }
  for (const s of surfaces.filter(
    (s) => s.kind === 'ceiling' || s.kind === 'step' || s.kind === 'extra',
  )) {
    out.push(
      svgPolygon(s.points.map(project), {
        fill: 'none',
        stroke: s.kind === 'extra' ? KIND_COLOR.extra : CEILING_EDGE,
        'stroke-width': 2,
      }),
    )
  }
  const { min, max } = stats.bounds
  const front = project({ x: 0, y: min.y, z: 0 })
  const back = project({ x: 0, y: max.y, z: 0 })
  out.push(svgLine(front, back, { stroke: OUTLINE, 'stroke-width': 3 }))
  for (const s of surfaces.filter((s) => s.kind === 'ceiling')) {
    const c = project(centroid(s.points))
    out.push(
      labelSvg(`${s.name} ${heightText(s)}`, c.x, c.y - 10, 12, NAME_BLUE),
    )
  }
  out.push(
    labelSvg('front wall', front.x + 40, front.y + 18, 11, EDGE),
    labelSvg('back wall', back.x - 40, back.y + 18, 11, EDGE),
    ...modelPointsSvg(scene, project),
    panelTitleSvg(box, 'Side section (seen from the left wall)'),
  )
  return out
}
