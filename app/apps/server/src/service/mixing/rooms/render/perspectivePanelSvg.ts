import { labelSvg } from './labelSvg'
import { modelPointsSvg } from './modelPointsSvg'
import { panelTitleSvg } from './panelTitleSvg'
import { perspectiveProjection } from './perspectiveProjection'
import { CEILING_EDGE, EDGE, NAME_BLUE } from './renderColors'
import type { Box, Scene } from './renderTypes'
import { surfaceColor } from './surfaceColor'
import { svgPolygon } from './svg'
import { centroid, dot, sub } from './vector'
import type { Surface } from '../types'

const overhead = (s: Surface) => s.kind === 'ceiling' || s.kind === 'step'

/**
 * A cut-away 3D view: the surfaces facing the camera solid, farthest first;
 * the ones facing away (the near walls, the ceiling) only dashed outlines.
 */
export function perspectivePanelSvg(
  scene: Scene,
  box: Box,
  direction: { x: number; y: number; z: number },
  title: string,
): string[] {
  const { geometry } = scene
  const { project, eye } = perspectiveProjection(geometry, direction, box)
  const faces = geometry.surfaces.map((s) => {
    const c = centroid(s.points)
    const toEye = sub(eye, c)
    return {
      s,
      facing: !s.boundary || dot(s.normal, toEye) > 0,
      depth: Math.sqrt(dot(toEye, toEye)),
      pts: s.points.map(project),
    }
  })
  const out: string[] = []
  for (const f of faces
    .filter((f) => f.facing)
    .sort((a, b) => b.depth - a.depth)) {
    out.push(
      svgPolygon(f.pts, {
        fill: surfaceColor(f.s, geometry),
        'fill-opacity': 0.92,
        stroke: EDGE,
        'stroke-width': 1.2,
      }),
    )
  }
  for (const f of faces.filter((f) => !f.facing && overhead(f.s))) {
    out.push(
      svgPolygon(f.pts, {
        fill: surfaceColor(f.s, geometry),
        'fill-opacity': 0.18,
      }),
    )
  }
  out.push(...modelPointsSvg(scene, project))
  for (const f of faces.filter((f) => !f.facing)) {
    out.push(
      svgPolygon(f.pts, {
        fill: 'none',
        stroke: overhead(f.s) ? CEILING_EDGE : '#718096',
        'stroke-width': overhead(f.s) ? 1.6 : 1,
        'stroke-dasharray': '5 4',
      }),
    )
  }
  for (const f of faces.filter(
    (f) => f.s.kind === 'ceiling' || f.s.kind === 'extra',
  )) {
    const c = project(centroid(f.s.points))
    out.push(labelSvg(f.s.name, c.x, c.y, 12, NAME_BLUE))
  }
  out.push(panelTitleSvg(box, title))
  return out
}
