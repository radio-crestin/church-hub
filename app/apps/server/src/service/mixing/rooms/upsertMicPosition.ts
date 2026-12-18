import { changeRoom } from './changeRoom'
import type { MicPositionInput } from './schemas'
import { slugify } from './slugify'
import { stripUndefined } from './stripUndefined'
import type { MicPosition } from './types'
import { MixingInputError } from '../console/mixingErrors'

/** Adds a measurement-mic position or changes one; only one stays primary. */
export function upsertMicPosition(
  roomId: string,
  input: MicPositionInput,
): MicPosition {
  let saved!: MicPosition
  changeRoom(roomId, (room) => {
    const id = input.id ?? (input.name ? slugify(input.name) : undefined)
    if (!id) {
      throw new MixingInputError(
        'A mic position needs an id (to change it) or a name (to add it)',
      )
    }
    const index = room.micPositions.findIndex((m) => m.id === id)
    const was = room.micPositions[index]
    if (!was && (!input.name || !input.position)) {
      throw new MixingInputError(
        `No mic position "${id}" in this room; give a name and a position {x, y, z} to add it`,
      )
    }
    saved = { ...was, ...stripUndefined(input), id } as MicPosition
    if (was) room.micPositions[index] = saved
    else room.micPositions.push(saved)
    if (saved.primary) {
      for (const m of room.micPositions) if (m.id !== id) delete m.primary
    }
  })
  return saved
}
