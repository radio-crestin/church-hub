import { getExternalInterfaces } from './getExternalInterfaces'

/** The address other devices are given for this computer; null without a network. */
export function defaultNetworkAddress(): string | null {
  return getExternalInterfaces()[0]?.address ?? null
}
