import { followsChosenConsole } from './followsChosenConsole'
import type { VirtualDevice } from './types'
import { listSavedConsoles } from '../../../consoles/listSavedConsoles'
import { activeRoomId } from '../../../rooms/activeRoomId'
import { findRoom } from '../../../rooms/findRoom'
import { virtualTag } from '../../consoleTag'
import type { VirtualMixerSaved } from '../types'

/** A virtual mixer as a device: its console, the room it mixes for, and whether it follows the chosen console now. */
export function describeVirtualDevice(mixer: VirtualMixerSaved): VirtualDevice {
  const source = listSavedConsoles().find((c) => c.id === mixer.sourceConsoleId)
  const roomId =
    [mixer.roomId, source?.roomId].find((id) => id && findRoom(id)) ??
    activeRoomId()
  return {
    id: mixer.id,
    kind: 'software',
    name: virtualTag(mixer).name,
    sourceDeviceId: mixer.sourceConsoleId,
    sourceName: source?.name ?? null,
    roomId,
    following: followsChosenConsole(mixer),
  }
}
