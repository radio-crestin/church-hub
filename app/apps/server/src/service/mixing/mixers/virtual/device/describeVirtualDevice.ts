import { followsChosenConsole } from './followsChosenConsole'
import type { VirtualDevice, VirtualDeviceSettings } from './types'
import { listSavedConsoles } from '../../../consoles/listSavedConsoles'
import { activeRoomId } from '../../../rooms/activeRoomId'
import { findRoom } from '../../../rooms/findRoom'
import { VIRTUAL_MIXER_ID } from '../../types'

/** The broadcast mix as a device: its console, the room it mixes for, and whether it follows the chosen console now. */
export function describeVirtualDevice(
  settings: VirtualDeviceSettings,
): VirtualDevice {
  const source = listSavedConsoles().find(
    (c) => c.id === settings.sourceConsoleId,
  )
  const roomId =
    [settings.roomId, source?.roomId].find((id) => id && findRoom(id)) ??
    activeRoomId()
  return {
    id: VIRTUAL_MIXER_ID,
    kind: 'software',
    name: settings.name,
    sourceDeviceId: settings.sourceConsoleId,
    sourceName: source?.name ?? null,
    roomId,
    following: followsChosenConsole(),
  }
}
