import { readVirtualDevice, VIRTUAL_DEVICE_KEY } from './readVirtualDevice'
import type { VirtualDeviceSettings } from './types'
import { upsertSetting } from '../../../../settings'
import { MixingInputError } from '../../../console/mixingErrors'
import { findSavedConsole } from '../../../consoles/findSavedConsole'
import { emitMixingEvent } from '../../../mixingEvents'
import { getRoom } from '../../../rooms/getRoom'

/** The name it gets when none is given. */
export const VIRTUAL_DEVICE_NAME = 'Broadcast mix'

/**
 * Lists the broadcast mix as a device or changes it: its name, the console
 * it reads from (null: whichever is chosen) and its own room (null: its
 * console's). Checks the console and the room exist.
 */
export function upsertVirtualDevice(patch: {
  name?: string
  sourceConsoleId?: string | null
  roomId?: string | null
}): VirtualDeviceSettings {
  const saved = readVirtualDevice()
  if (patch.sourceConsoleId) findSavedConsole(patch.sourceConsoleId)
  if (patch.roomId) getRoom(patch.roomId)
  const name = patch.name?.trim()
  if (patch.name !== undefined && !name) {
    throw new MixingInputError('A name needs at least one letter')
  }
  const next: VirtualDeviceSettings = {
    name: name ?? saved?.name ?? VIRTUAL_DEVICE_NAME,
    sourceConsoleId:
      patch.sourceConsoleId === undefined
        ? (saved?.sourceConsoleId ?? null)
        : patch.sourceConsoleId,
  }
  const roomId = patch.roomId === undefined ? saved?.roomId : patch.roomId
  if (roomId) next.roomId = roomId
  const result = upsertSetting('app_settings', {
    key: VIRTUAL_DEVICE_KEY,
    value: JSON.stringify(next),
  })
  if (!result.success) {
    throw new Error(`Saving the broadcast mix failed: ${result.error}`)
  }
  emitMixingEvent({ type: 'consoles' })
  return next
}
