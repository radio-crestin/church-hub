import { outsideReason } from './geometry'
import { roomGeometry } from './roomGeometry'
import type { Room } from './types'

/** Speakers and mic positions outside the room's model: usually a typo or a wrong origin. */
export function positionWarnings(room: Room): string[] {
  const geometry = roomGeometry(room)
  if (!geometry) return []
  const items = [
    ...room.speakers.flatMap((s) =>
      s.position ? [{ label: `speaker "${s.name}"`, at: s.position }] : [],
    ),
    ...room.micPositions.map((p) => ({
      label: `mic position "${p.name}"`,
      at: p.position,
    })),
  ]
  return items.flatMap(({ label, at }) => {
    const reason = outsideReason(geometry, at)
    return reason ? [`${label} is outside the room: ${reason}`] : []
  })
}
