import { aimVector } from './aimVector'
import { labelSvg } from './labelSvg'
import { MARKER_COLOR, MIC_COLOR } from './renderColors'
import type { Project, Scene } from './renderTypes'
import { speakerColor } from './speakerColor'
import { svgCircle, svgLine, svgRect } from './svg'
import { add } from './vector'

/** Speakers (a square and an aim line), mic positions (a dot) and markers (a cross), named. */
export function modelPointsSvg(scene: Scene, project: Project): string[] {
  const out: string[] = []
  for (const s of scene.speakers) {
    if (!s.position) continue
    const p = project(s.position)
    const tip = project(add(s.position, aimVector(s), 0.6))
    const color = speakerColor(s.role)
    out.push(
      svgLine(p, tip, { stroke: color, 'stroke-width': 2 }),
      svgRect(p.x - 7, p.y - 7, 14, 14, { fill: color }),
      labelSvg(s.name, p.x, p.y - 12, 12, color),
    )
  }
  for (const m of scene.micPositions) {
    const p = project(m.position)
    out.push(
      svgCircle(p, m.primary ? 7 : 5, { fill: MIC_COLOR }),
      labelSvg(m.name, p.x, p.y + 20, 12, MIC_COLOR),
    )
  }
  for (const m of scene.markers) {
    const p = project(m.position)
    const cross = { stroke: MARKER_COLOR, 'stroke-width': 3 }
    out.push(
      svgLine({ x: p.x - 7, y: p.y - 7 }, { x: p.x + 7, y: p.y + 7 }, cross),
      svgLine({ x: p.x + 7, y: p.y - 7 }, { x: p.x - 7, y: p.y + 7 }, cross),
      labelSvg(m.label, p.x, p.y - 12, 12, MARKER_COLOR),
    )
  }
  return out
}
