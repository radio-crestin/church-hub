import type { BroadcastSaved, Strip } from '../types'

/** The one sound input of this computer a mix takes all its sound from; null: it has more than one, or the console's. */
export function onlyInput(
  saved: BroadcastSaved | undefined,
): NonNullable<Strip['device']> | null {
  const [first, ...others] = saved?.config.channels ?? []
  const device = first?.device
  if (!device) return null
  return others.every((channel) => channel.device?.id === device.id)
    ? device
    : null
}
