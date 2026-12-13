import { isIP } from 'node:net'

import type { DeliveryFailure } from '../deliveryFailure'

const familyOf = (address: string | undefined) => isIP(address ?? '')

/**
 * Which address to try after `addresses[index]` failed with `failure`: the
 * next one when it couldn't connect; after a timeout, the next of the other
 * family (the one it took may be a dead path). -1 to stop.
 */
export function nextAddress(
  addresses: string[],
  index: number,
  failure: DeliveryFailure | null,
): number {
  if (failure === 'connection_refused' || failure === 'unreachable') {
    return index + 1
  }
  if (failure !== 'timeout') return -1
  const family = familyOf(addresses[index])
  return addresses.findIndex((a, i) => i > index && familyOf(a) !== family)
}
