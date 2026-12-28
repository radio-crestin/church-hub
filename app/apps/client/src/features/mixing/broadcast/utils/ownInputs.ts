import type { BroadcastSaved, Strip } from '../types'

/** The sound inputs of this computer a mix takes all its sound from, each once; none: it takes the console's too. */
export function ownInputs(
  saved: BroadcastSaved | undefined,
): NonNullable<Strip['device']>[] {
  const channels = saved?.config.channels ?? []
  const byId = new Map(
    channels.flatMap(({ device }) => (device ? [[device.id, device]] : [])),
  )
  return channels.every(({ device }) => device) ? [...byId.values()] : []
}
