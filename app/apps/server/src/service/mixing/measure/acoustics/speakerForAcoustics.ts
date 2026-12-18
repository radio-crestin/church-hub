import { mixLabel } from '../../rooms/outputs/mixLabel'
import type { Speaker } from '../../rooms/types'
import { outputKey } from '../outputKey'

/** A speaker as the room-acoustics maths reads it: where it is, how it is aimed, what it serves and which mix feeds it. */
export function speakerForAcoustics(speaker: Speaker) {
  return {
    id: speaker.id,
    name: speaker.name,
    role: speaker.role,
    position: speaker.position ?? null,
    ...(speaker.aimDeg !== undefined && { aimDeg: speaker.aimDeg }),
    ...(speaker.tiltDeg !== undefined && { tiltDeg: speaker.tiltDeg }),
    ...(speaker.group && { group: speaker.group }),
    ...(speaker.servesPositionId && {
      servesPositionId: speaker.servesPositionId,
    }),
    ...(speaker.output && {
      output: {
        key: outputKey(speaker.output),
        label: mixLabel(speaker.output),
      },
    }),
  }
}
