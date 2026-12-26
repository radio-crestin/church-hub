import { MixingPermissionError } from './mixingErrors'
import { writesSetup } from './writesSetup'
import type { Permission } from '../../users'
import type { MixParam, MixTarget } from '../types'

/**
 * A write that changes the console's setup (routing, +48V, its own settings
 * and preferences) needs `mixing.setup` from whoever makes it, whichever way
 * it comes: an agent's tool, an undo, a restore with its setup, a proposal
 * the person applies (the agent proposed it, the person's rights apply it).
 */
export function requireSetupPermission(
  params: { target: MixTarget; param: MixParam }[],
  permissions: readonly Permission[],
): void {
  if (permissions.includes('mixing.setup') || !writesSetup(params)) return
  throw new MixingPermissionError(
    "Changing the console's setup (routing, +48V, its own settings and preferences), or adding, changing or removing a mixer, needs the mixing.setup permission",
  )
}
