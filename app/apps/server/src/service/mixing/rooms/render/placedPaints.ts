import { aimVector } from './aimVector'
import { ballSvg } from './ballSvg'
import { boxFaces, type Paint } from './boxFaces'
import type { Highlight } from './findHighlight'
import { line3Svg } from './line3Svg'
import { MIC_COLOR, SELECTED } from './renderColors'
import type { Scene } from './renderTypes'
import { speakerColor } from './speakerColor'
import { add, cross, scale, unit } from './vector'
import type { ViewCamera } from './viewCamera'
import type { SpeakerRole, Vec3 } from '../types'

/** A speaker's box, width × height × depth in metres, by its role. */
export const speakerBox = (role: SpeakerRole): [number, number, number] =>
  role === 'sub'
    ? [0.5, 0.45, 0.5]
    : role === 'monitor'
      ? [0.45, 0.3, 0.35]
      : [0.24, 0.38, 0.28]

/**
 * What is placed in the room, as the 3D view draws it: speakers as boxes
 * turned to their aim with an aim line, mic positions as balls, each with a
 * dashed line down to the floor.
 */
export function placedPaints(
  view: ViewCamera,
  scene: Scene,
  highlight: Highlight | undefined,
): Paint[] {
  const lit = (kind: Highlight['kind'], id: string) =>
    highlight?.kind === kind && highlight.id === id
  const dropLine = (p: Vec3, color: string) =>
    line3Svg(view, [{ ...p, z: 0 }, p], color, {
      opacity: 0.7,
      dash: '5 4',
      width: 1.2,
    })
  const paints: Paint[] = []
  for (const s of scene.speakers) {
    if (!s.position) continue
    const p = s.position
    const [w, h, d] = speakerBox(s.role)
    const aim = unit(aimVector(s))
    const across = unit(
      Math.abs(aim.z) > 0.99
        ? { x: 1, y: 0, z: 0 }
        : cross(aim, { x: 0, y: 0, z: 1 }),
    )
    const upward = cross(across, aim)
    const color = speakerColor(s.role)
    const axes: [Vec3, Vec3, Vec3] = [
      scale(across, w / 2),
      scale(upward, h / 2),
      scale(aim, d / 2),
    ]
    paints.push(
      ...boxFaces(view, p, axes, lit('speaker', s.id) ? SELECTED : color),
    )
    paints.push({
      depth: (view.project(p)?.depth ?? 0) - 0.01,
      svg:
        dropLine(p, color) +
        line3Svg(view, [p, add(p, aim, 0.8)], color, { width: 2.5 }),
    })
  }
  for (const m of scene.micPositions) {
    const color = lit('mic', m.id) ? SELECTED : MIC_COLOR
    paints.push({
      depth: view.project(m.position)?.depth ?? 0,
      svg:
        dropLine(m.position, MIC_COLOR) +
        ballSvg(view, m.position, m.primary ? 0.12 : 0.08, color),
    })
  }
  return paints
}
