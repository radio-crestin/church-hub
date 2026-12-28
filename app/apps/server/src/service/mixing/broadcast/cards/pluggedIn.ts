import { listAudioDevices } from '../../audio/listAudioDevices'
import type { InputDevice } from '../types'

/**
 * Which of a mix's sound inputs are plugged into this computer, by their ids; looked for again when one isn't in the
 * last listing. Never by name: a second microphone of the same model, which nobody put in the mix, would go out in the
 * place of one that is unplugged. A card that has another id in another socket is chosen again by a person.
 */
export async function pluggedIn(
  wanted: InputDevice[],
): Promise<ReadonlySet<string>> {
  const known = new Set((await listAudioDevices()).map(({ id }) => id))
  return wanted.every(({ id }) => known.has(id))
    ? known
    : new Set((await listAudioDevices(true)).map(({ id }) => id))
}
