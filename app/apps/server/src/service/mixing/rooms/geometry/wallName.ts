import type { Point2 } from '../types'

const NAMES: Array<[number, string]> = [
  [90, 'front wall'],
  [-90, 'back wall'],
  [0, 'left wall'],
  [180, 'right wall'],
  [-180, 'right wall'],
  [45, 'front-left wall'],
  [135, 'front-right wall'],
  [-45, 'back-left wall'],
  [-135, 'back-right wall'],
]

/** A wall named after the side of the room it stands on, from the direction it faces. */
export function wallName(inward: Point2): string {
  const angle = (Math.atan2(inward.y, inward.x) * 180) / Math.PI
  return NAMES.reduce((best, cand) =>
    Math.abs(cand[0] - angle) < Math.abs(best[0] - angle) ? cand : best,
  )[1]
}
