import { currentConsole } from '../../recordings/currentConsole'
import { pickAudioDevice } from '../../recordings/recorder/pickAudioDevice'

/** A sound card as the engine opens it. */
export interface EngineCard {
  deviceId: string
  sampleRate?: number
}

/** The card the connected console's inputs come on: the one its recordings use (the practice mixer's own card). */
export async function consoleCard(): Promise<EngineCard> {
  const { session, key } = currentConsole()
  const picked = await pickAudioDevice(session.address.kind, key, 'input')
  return {
    deviceId: picked.device.id,
    ...(picked.sampleRate && { sampleRate: picked.sampleRate }),
  }
}
