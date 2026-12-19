import type { CheckPermission } from '../middleware/route-permissions'
import { type MixTarget, setupOfParam } from '../service/mixing'

/**
 * Checks the parameters a request writes beyond its route's permission: the
 * console's setup (routing, +48V, its own settings) needs `mixing.setup`,
 * the mix's sound only the route's. Null when allowed, else the refusal.
 */
export function refuseSetup(
  params: { target: MixTarget; param: string }[],
  checkPermission: CheckPermission,
): Response | null {
  const setup = params.some(({ target, param }) => setupOfParam(target, param))
  return setup ? checkPermission('mixing.setup') : null
}
