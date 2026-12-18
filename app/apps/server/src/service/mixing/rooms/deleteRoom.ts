import { rmSync } from 'node:fs'

import { deleteRoomRow } from './deleteRoomRow'
import { getRoom } from './getRoom'
import { readRooms } from './readRooms'
import { roomDir } from './roomDir'
import { MixingConflictError, MixingInputError } from '../console/mixingErrors'
import { deleteRoomConsoleSetups } from '../console-setup/store/deleteRoomConsoleSetups'
import { listSavedConsoles } from '../consoles/listSavedConsoles'
import { writeSavedConsoles } from '../consoles/writeSavedConsoles'
import { measurementInRoom } from '../measure/sweep/measurementLocks'
import { deleteMemory } from '../memory/deleteMemory'
import { deleteStage } from '../stage/deleteStage'

/**
 * Deletes a room with its pictures, memory, stage and console setups; consoles that mixed in
 * it go back to the first room. The last room stays: there is always one,
 * and a room being measured stays until the measurement ends (its
 * recordings would make its folder again).
 */
export function deleteRoom(roomId: string): void {
  getRoom(roomId)
  const measuring = measurementInRoom(roomId)
  if (measuring) {
    throw new MixingConflictError(
      `The room is being measured (${measuring.measurementId}): delete it once the measurement ends`,
    )
  }
  if (readRooms().length === 1) {
    throw new MixingInputError(
      'This is the only room: rename it instead (room_update)',
    )
  }
  const consoles = listSavedConsoles()
  if (consoles.some((c) => c.roomId === roomId)) {
    writeSavedConsoles(
      consoles.map((c) =>
        c.roomId === roomId ? { ...c, roomId: undefined } : c,
      ),
    )
  }
  deleteMemory({ scope: 'room', key: roomId })
  deleteStage(roomId)
  deleteRoomConsoleSetups(roomId)
  rmSync(roomDir(roomId), { recursive: true, force: true })
  deleteRoomRow(roomId)
}
