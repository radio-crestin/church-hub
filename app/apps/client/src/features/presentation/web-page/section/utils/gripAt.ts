import type { Grip } from './shapeSection'
import type { PictureBox } from '../../hooks/usePictureBox'
import type { WebPageSection } from '../../types'

/** How near an edge a mouse, and a finger, takes hold of it. */
const MOUSE_REACH = 10
const FINGER_REACH = 24

/**
 * What a hand takes hold of at a point of the picture (in parts of it): an edge
 * or a corner, the whole section ({ x: 0, y: 0 }), or null beside it. Inside a
 * small one its middle stays free, to move it by.
 */
export function gripAt(
  point: { x: number; y: number },
  section: WebPageSection,
  box: PictureBox,
  isFinger: boolean,
): Grip | null {
  const reach = isFinger ? FINGER_REACH : MOUSE_REACH
  const x = edgeAt(point.x - section.x, section.width, box.width, reach)
  const y = edgeAt(point.y - section.y, section.height, box.height, reach)
  return x === null || y === null ? null : { x, y }
}

function edgeAt(
  at: number,
  size: number,
  pixels: number,
  reach: number,
): Grip['x'] | null {
  const [from, to] = [at * pixels, (size - at) * pixels]
  const inside = Math.min(reach, (size * pixels) / 4)
  if (from < -reach || to < -reach) return null
  if (from < inside) return -1
  return to < inside ? 1 : 0
}
