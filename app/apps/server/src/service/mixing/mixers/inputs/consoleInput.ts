import type { MixerInput } from './types'
import { isConsoleConnected } from '../../broadcast/follow/isConsoleConnected'
import { mixingLogger } from '../../logger'
import { currentConsole } from '../../recordings/currentConsole'
import { channelNamesNow } from '../../recordings/recorder/channelNamesNow'
import {
  type PickedAudioDevice,
  pickAudioDevice,
} from '../../recordings/recorder/pickAudioDevice'
import { readRouting } from '../../routing/readRouting'
import { usbSendCarries } from '../../routing/usbSendCarries'

/** The connected console over USB, each input named as the console names what it sends there; null: none, or no USB cable. */
export async function consoleInput(): Promise<{
  input: MixerInput
  deviceId: string
} | null> {
  if (!isConsoleConnected()) return null
  const { session, key, device } = currentConsole()
  let picked: PickedAudioDevice
  try {
    picked = await pickAudioDevice(session.address.kind, key, 'input')
  } catch (error) {
    mixingLogger.debug('The console has no USB card on this computer', {
      error: String(error),
    })
    return null
  }
  const snapshot = await readRouting(session)
  const names = channelNamesNow()
  const channels = Array.from({ length: picked.channels }, (_, i) => {
    const { input, channels: taken } = usbSendCarries(snapshot, i + 1)
    const named = taken.map((ch) => names[String(ch)]).find(Boolean)
    return { source: i + 1, name: named ?? input, pan: 0 }
  })
  return {
    deviceId: picked.device.id,
    input: {
      kind: 'console',
      device: null,
      name: device.name,
      channels,
      isDefault: false,
    },
  }
}
