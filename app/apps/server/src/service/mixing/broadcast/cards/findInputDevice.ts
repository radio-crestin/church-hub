import { listAudioDevices } from '../../audio/listAudioDevices'
import type { AudioDevice } from '../../audio/types'
import type { InputDevice } from '../types'

const match = (devices: AudioDevice[], { id, name }: InputDevice) =>
  devices.find((d) => d.id === id) ??
  // Some systems give a card another id in another socket.
  devices.find((d) => d.name === name && d.inputs > 0)

/** A channel's sound input among this computer's, looked for again when it isn't in the last listing; null: not plugged in. */
export async function findInputDevice(
  device: InputDevice,
): Promise<AudioDevice | null> {
  return (
    match(await listAudioDevices(), device) ??
    match(await listAudioDevices(true), device) ??
    null
  )
}
