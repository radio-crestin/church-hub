import type { CheckPermission } from '../middleware/route-permissions'
import { type MixTarget, writesSetup } from '../service/mixing'

/**
 * Checks the parameters a request writes beyond its route's permission: the
 * console's setup (routing, +48V, its own settings and preferences) needs
 * `mixing.setup`, the mix's sound (a mute group too) only the route's. Null
 * when allowed, else the refusal.
 */
export function refuseSetup(
  params: { target: MixTarget; param: string }[],
  checkPermission: CheckPermission,
): Response | null {
  return writesSetup(params) ? checkPermission('mixing.setup') : null
}

/** A restore with its setup (a scene's or a moment's) writes routing, +48V and the console's settings: `mixing.setup`, unless it is a dry run. */
export function refuseSetupRestore(
  { withSetup, dryRun }: { withSetup: boolean; dryRun?: boolean },
  checkPermission: CheckPermission,
): Response | null {
  return withSetup && !dryRun ? checkPermission('mixing.setup') : null
}
