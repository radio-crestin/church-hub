import type { Permission } from '../../users'
import { MixingPermissionError } from '../console/mixingErrors'
import { setupOfParam } from '../console/setupOfParam'
import type { MixValue } from '../types'

/**
 * A proposal that changes the console's setup (routing, +48V, its own
 * settings) needs `mixing.setup` from the person applying it, as their own
 * write would: the agent proposed it, the person's rights apply it.
 */
export function requireSetupPermission(
  changes: MixValue[],
  permissions: readonly Permission[],
): void {
  if (permissions.includes('mixing.setup')) return
  if (!changes.some((change) => setupOfParam(change.target, change.param))) {
    return
  }
  throw new MixingPermissionError(
    "Applying a change to the console's setup (routing, +48V) needs the mixing.setup permission",
  )
}
