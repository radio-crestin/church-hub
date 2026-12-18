import { rmSync } from 'node:fs'

import { deleteRoomRow } from './deleteRoomRow'
import { getRoom } from './getRoom'
import { readRooms } from './readRooms'
import { roomDir } from './roomDir'
import { MixingInputError } from '../console/mixingErrors'
import { listSavedConsoles } from '../consoles/listSavedConsoles'
import { writeSavedConsoles } from '../consoles/writeSavedConsoles'
import { deleteMemory } from '../memory/deleteMemory'

/**
 * Deletes a room with its pictures and its memory; consoles that mixed in
 * it go back to the first room. The last room stays: there is always one.
 */
export function deleteRoom(roomId: string): void {
  getRoom(roomId)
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
  rmSync(roomDir(roomId), { recursive: true, force: true })
  deleteRoomRow(roomId)
}
