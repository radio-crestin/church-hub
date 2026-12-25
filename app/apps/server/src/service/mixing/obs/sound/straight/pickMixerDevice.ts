import { looksLikeMixer } from '../../inventory/looksLikeMixer'

/** One sound device as OBS offers it to an input. */
export interface ObsDevice {
  itemName: string
  itemValue: string
  itemEnabled: boolean
}

/** The channels a device's name says it has: "IN 1-2 (X-USB)" → [1, 2]. */
function channelsOf(name: string): [number, number] | null {
  const pair = /(\d+)\s*[-–/]\s*(\d+)/.exec(name)
  return pair ? [Number(pair[1]), Number(pair[2])] : null
}

/**
 * The device that carries the mixer's sound: the only one that looks like the mixer, or, where the mixer comes in
 * pairs, the pair with the card channels of its own mix (`backup`). Null when none is, or it can't be told which.
 */
export function pickMixerDevice(
  devices: ObsDevice[],
  backup: number[],
): ObsDevice | null {
  const mixers = devices.filter(
    (d) =>
      d.itemEnabled !== false &&
      (looksLikeMixer(d.itemName) || looksLikeMixer(d.itemValue)),
  )
  if (mixers.length <= 1) return mixers[0] ?? null
  const holding = mixers.filter(({ itemName }) => {
    const channels = channelsOf(itemName)
    return (
      channels !== null &&
      backup.length > 0 &&
      backup.every((c) => c >= channels[0] && c <= channels[1])
    )
  })
  return holding.length === 1 ? (holding[0] ?? null) : null
}
