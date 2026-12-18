import type { Highlight } from './findHighlight'
import { labelSvg } from './labelSvg'
import { pillSvg } from './pillSvg'
import { speakerBox } from './placedPaints'
import { MIC_COLOR, NAME_BLUE, SELECTED } from './renderColors'
import type { Scene } from './renderTypes'
import { speakerColor } from './speakerColor'
import { svgCircle } from './svg'
import { centroid } from './vector'
import type { ViewCamera } from './viewCamera'
import type { Vec3 } from '../types'

/**
 * The badges the 3D view floats just above each item (a white disc with the
 * item's colour), its name in a pill with labels on or when highlighted; and
 * the names of the furniture (with labels) or of a highlighted surface.
 */
export function badgesSvg(
  view: ViewCamera,
  scene: Scene,
  opts: { labels: boolean; highlight?: Highlight; k: number },
): string[] {
  const { labels, highlight, k } = opts
  const badges: {
    kind: Highlight['kind']
    id: string
    name: string
    color: string
    at: Vec3
  }[] = [
    ...scene.micPositions.map((m) => ({
      kind: 'mic' as const,
      id: m.id,
      name: m.name,
      color: MIC_COLOR,
      at: { ...m.position, z: m.position.z + 0.2 },
    })),
    ...scene.speakers.flatMap((s) =>
      s.position
        ? [
            {
              kind: 'speaker' as const,
              id: s.id,
              name: s.name,
              color: speakerColor(s.role),
              at: {
                ...s.position,
                z: s.position.z + speakerBox(s.role)[1] / 2 + 0.22,
              },
            },
          ]
        : [],
    ),
  ]
  const out: string[] = []
  for (const b of badges) {
    const at = view.project(b.at)
    if (!at) continue
    const selected = highlight?.kind === b.kind && highlight.id === b.id
    out.push(
      svgCircle(at, 11 * k, {
        fill: '#ffffff',
        'fill-opacity': 0.95,
        stroke: selected ? SELECTED : '#c1c9d2',
        'stroke-width': selected ? 2.5 * k : 1,
      }),
      svgCircle(at, 6 * k, { fill: b.color }),
    )
    if (labels || selected) out.push(pillSvg(b.name, at.x, at.y - 14 * k, k))
  }
  for (const s of scene.geometry.surfaces) {
    const named =
      (s.kind === 'extra' && labels) ||
      (highlight?.kind === 'surface' && highlight.id === s.id)
    if (!named) continue
    const at = view.project(centroid(s.points))
    if (at)
      out.push(labelSvg(s.name, at.x, at.y, Math.round(12 * k), NAME_BLUE))
  }
  return out
}
