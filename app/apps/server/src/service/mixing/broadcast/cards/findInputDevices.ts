import { listAudioDevices } from '../../audio/listAudioDevices'
import type { AudioDevice } from '../../audio/types'
import type { InputDevice } from '../types'

/**
 * Each by its id, else by its name: some systems give a card another id in another socket. Never one that is another's
 * already: of two microphones of one model, the one unplugged would play the other.
 */
function matchAll(
  devices: AudioDevice[],
  wanted: InputDevice[],
): (AudioDevice | null)[] {
  const byId = wanted.map(({ id }) => devices.find((d) => d.id === id) ?? null)
  const used = new Set(byId.map((device) => device?.id))
  return wanted.map(({ name }, i) => {
    const there = byId[i]
    if (there) return there
    const moved = devices.find(
      (d) => d.name === name && d.inputs > 0 && !used.has(d.id),
    )
    if (!moved) return null
    used.add(moved.id)
    return moved
  })
}

/** A mix's sound inputs among this computer's, looked for again when one isn't in the last listing; null: not plugged in. */
export async function findInputDevices(
  wanted: InputDevice[],
): Promise<(AudioDevice | null)[]> {
  const found = matchAll(await listAudioDevices(), wanted)
  return found.includes(null)
    ? matchAll(await listAudioDevices(true), wanted)
    : found
}
