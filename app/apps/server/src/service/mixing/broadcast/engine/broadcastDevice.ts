import { currentConsole } from '../../recordings/currentConsole'
import { pickAudioDevice } from '../../recordings/recorder/pickAudioDevice'

/** The card the broadcast mix taps: the one the connected console's recordings use (the practice mixer's own card). */
export async function broadcastDevice(): Promise<{
  deviceId: string
  sampleRate?: number
}> {
  const { session, key } = currentConsole()
  const picked = await pickAudioDevice(session.address.kind, key, 'input')
  return {
    deviceId: picked.device.id,
    ...(picked.sampleRate && { sampleRate: picked.sampleRate }),
  }
}
