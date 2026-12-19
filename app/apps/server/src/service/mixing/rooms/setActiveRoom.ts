import { NO_CONSOLE_ROOM_KEY } from './activeRoomId'
import { getRoom } from './getRoom'
import { upsertSetting } from '../../settings'
import { upsertSavedConsole } from '../consoles/upsertSavedConsole'
import { emitMixingEvent } from '../mixingEvents'
import { getActiveConsole } from '../tools/getActiveConsole'

/** Makes this the active console's room (or the room while no console is chosen). */
export function setActiveRoom(roomId: string): void {
  getRoom(roomId)
  const active = getActiveConsole().console
  if (active) {
    upsertSavedConsole({ ...active, roomId })
  } else {
    const result = upsertSetting('app_settings', {
      key: NO_CONSOLE_ROOM_KEY,
      value: roomId,
    })
    if (!result.success)
      throw new Error(`Choosing the room failed: ${result.error}`)
  }
  emitMixingEvent({ type: 'rooms' })
}
