import type { MixerValue } from './types'
import { sendConsoleStates } from '../../broadcast/follow/consoleFollow'
import { MixingInputError } from '../../console/mixingErrors'
import { findSavedConsole } from '../../consoles/findSavedConsole'
import { mixingLogger } from '../../logger'
import { getRoom } from '../../rooms/getRoom'
import { findVirtualMixer } from '../virtual/findVirtualMixer'
import { deleteVirtualMixer } from '../virtual/store/deleteVirtualMixer'
import { upsertVirtualMixer } from '../virtual/store/upsertVirtualMixer'
import {
  deleteVirtualConfigs,
  restoreVirtualMixer,
} from '../virtual/virtualMixerCopy'

/** The console its inputs come from changed: a running mix hears which of them are open there. */
const followNewConsole = () =>
  sendConsoleStates({ force: false }).catch((error) =>
    mixingLogger.warn('The virtual mixer missed its new console', {
      error: String(error),
    }),
  )

/** Changes a virtual mixer itself: '' clears a setting, and as `saved` removes the mixer, which must not be playing. */
export async function writeVirtualValue({
  target: { id },
  param,
  value,
}: MixerValue): Promise<void> {
  const text = String(value)
  if (param === 'saved') {
    if (text) {
      restoreVirtualMixer(JSON.parse(text))
      return
    }
    deleteVirtualMixer(id)
    deleteVirtualConfigs(id)
    return
  }
  const mixer = findVirtualMixer(id)
  switch (param) {
    case 'name':
      upsertVirtualMixer({ ...mixer, name: text || null })
      return
    case 'roomId': {
      const { roomId: _, ...rest } = mixer
      if (text) getRoom(text)
      upsertVirtualMixer(text ? { ...rest, roomId: text } : rest)
      return
    }
    case 'sourceConsoleId':
      if (text) findSavedConsole(text)
      upsertVirtualMixer({ ...mixer, sourceConsoleId: text || null })
      await followNewConsole()
      return
    default:
      throw new MixingInputError(`A virtual mixer has no "${param}" to set`)
  }
}
