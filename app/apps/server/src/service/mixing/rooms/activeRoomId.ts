import { readRooms } from './readRooms'
import { getSetting } from '../../settings'
import { getActiveConsole } from '../tools/getActiveConsole'

/** The room chosen while no console is (app_settings, never synced). */
export const NO_CONSOLE_ROOM_KEY = 'mixing_room'

/**
 * The room the active console mixes in: the one chosen for it (each saved
 * console keeps its own), else the one chosen with no console, else the
 * first room ("main").
 */
export function activeRoomId(): string {
  const chosen =
    getActiveConsole().console?.roomId ??
    getSetting('app_settings', NO_CONSOLE_ROOM_KEY)?.value
  const rooms = readRooms()
  const room = rooms.find((r) => r.id === chosen) ?? rooms[0]
  if (!room)
    throw new Error('No room: the add_mixing_rooms migration made none')
  return room.id
}
