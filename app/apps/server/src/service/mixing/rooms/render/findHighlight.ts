import { MixingInputError } from '../../console/mixingErrors'
import type { Room, RoomGeometry } from '../types'

export interface Highlight {
  kind: 'speaker' | 'mic' | 'surface'
  id: string
}

/** Which speaker, mic position or surface an id names; an error listing the ids otherwise. */
export function findHighlight(
  room: Room,
  geometry: RoomGeometry,
  id: string,
): Highlight {
  if (room.speakers.some((s) => s.id === id)) return { kind: 'speaker', id }
  if (room.micPositions.some((m) => m.id === id)) return { kind: 'mic', id }
  if (geometry.surfaces.some((s) => s.id === id)) return { kind: 'surface', id }
  const ids = [
    ...room.speakers,
    ...room.micPositions,
    ...geometry.surfaces,
  ].map((x) => x.id)
  throw new MixingInputError(
    `Nothing in this room has the id "${id}". Ids: ${ids.join(', ')}`,
  )
}
