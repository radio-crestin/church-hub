import { sendConsoleStates } from '../../broadcast/follow/consoleFollow'
import { MixingInputError } from '../../console/mixingErrors'
import { mixingLogger } from '../../logger'
import { describeVirtualDevice } from '../../mixers/virtual/device/describeVirtualDevice'
import { readVirtualDevice } from '../../mixers/virtual/device/readVirtualDevice'
import type { VirtualDevice } from '../../mixers/virtual/device/types'
import { upsertVirtualDevice } from '../../mixers/virtual/device/upsertVirtualDevice'

/** device_update on the broadcast mix (deviceId "virtual"): its name, its console, its own room. */
export async function updateSoftwareMixer(edit: {
  name?: string
  sourceDeviceId?: string | null
  roomId?: string | null
  consoleOnly: string[]
}): Promise<VirtualDevice> {
  if (!readVirtualDevice()) {
    throw new MixingInputError(
      'The broadcast mix is not in the device list yet: add it with device_add_software_mixer',
    )
  }
  if (edit.consoleOnly.length > 0) {
    throw new MixingInputError(
      `The broadcast mix has no ${edit.consoleOnly.join(', ')}: those are a console's`,
    )
  }
  const saved = upsertVirtualDevice({
    ...(edit.name !== undefined && { name: edit.name }),
    ...(edit.sourceDeviceId !== undefined && {
      sourceConsoleId: edit.sourceDeviceId,
    }),
    ...(edit.roomId !== undefined && { roomId: edit.roomId }),
  })
  await sendConsoleStates({ force: false }).catch((error) =>
    mixingLogger.warn('The broadcast mix missed its new console', {
      error: String(error),
    }),
  )
  return describeVirtualDevice(saved)
}
