import type { RoutingSnapshot } from '../types'
import { xairAddress } from '../xairAddresses'
import { xairNamesOf } from '../xairNamesOf'

/** Channel names by input number for a recording plan, from the snapshot: Ch 1-16, and 17-18 the aux return's. */
export function xairRecordingNames(
  snapshot: RoutingSnapshot,
): Record<string, string> {
  const names: Record<string, string> = {}
  for (const [channel, name] of Object.entries(xairNamesOf(snapshot))) {
    if (name) names[channel] = name
  }
  const aux = snapshot.values[xairAddress.name(17)]
  if (aux !== undefined && aux !== '') names['17'] = names['18'] = String(aux)
  return names
}
