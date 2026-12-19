import type { Permission } from '../../users'
import { mixParamOfAddress } from '../console/mixParamOfAddress'
import { requireSetupPermission } from '../console/requireSetupPermission'

/** Routing written by OSC address is the console's setup: `mixing.setup`, by the one rule (requireSetupPermission). */
export function requireRoutingSetup(
  addresses: string[],
  permissions: readonly Permission[],
): void {
  requireSetupPermission(
    addresses.map((address) => mixParamOfAddress(address)),
    permissions,
  )
}
