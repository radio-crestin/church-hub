import type { Paint } from './boxFaces'
import type { Highlight } from './findHighlight'
import { CEILING_EDGE, EDGE, SELECTED } from './renderColors'
import { shade } from './shade'
import { surfaceColor } from './surfaceColor'
import { svgPolygon } from './svg'
import { centroid, dot, sub } from './vector'
import type { ViewCamera } from './viewCamera'
import type { RoomGeometry } from '../types'

/**
 * The room's surfaces sorted for the cut-away view: the shell facing the
 * camera (painted first), the ghosted near side (painted last, so the inside
 * shows) and the furniture, painted among what is placed in the room. `tint`
 * (surface id → colour) replaces a surface's own colour, for an overlay.
 */
export function surfacePaints(
  view: ViewCamera,
  geometry: RoomGeometry,
  highlight: Highlight | undefined,
  tint: Record<string, string> = {},
): { shell: Paint[]; ghosts: Paint[]; things: Paint[] } {
  const shell: Paint[] = []
  const ghosts: Paint[] = []
  const things: Paint[] = []
  for (const s of geometry.surfaces) {
    const on = view.polygonOnScreen(s.points)
    if (!on) continue
    const facing =
      !s.boundary || dot(s.normal, sub(view.eye, centroid(s.points))) > 0
    const overhead = s.kind === 'ceiling' || s.kind === 'step'
    const selected = highlight?.kind === 'surface' && highlight.id === s.id
    const svg =
      svgPolygon(on.pts, {
        fill: shade(tint[s.id] ?? surfaceColor(s, geometry), s.normal),
        'fill-opacity': facing
          ? s.kind === 'extra'
            ? 0.9
            : 1
          : overhead
            ? 0.2
            : 0.06,
        stroke: selected ? SELECTED : overhead ? CEILING_EDGE : EDGE,
        'stroke-opacity': facing ? 1 : 0.35,
        'stroke-width': selected ? 3 : 1.2,
      }) +
      (selected
        ? svgPolygon(on.pts, { fill: SELECTED, 'fill-opacity': 0.18 })
        : '')
    const list = !s.boundary ? things : facing ? shell : ghosts
    list.push({ depth: on.depth, svg })
  }
  return { shell, ghosts, things }
}
