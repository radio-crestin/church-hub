import type { CheckPermission } from '../middleware/route-permissions'
import { type MixTarget, setupOfParam } from '../service/mixing'

/** A mute group (`/config/mute/N`) is pressed while mixing, like a mute, though the console keeps it among its settings. */
const MUTE_GROUP = /^\/config\/mute\/\d$/

/** Whether writing a parameter changes the console's setup: routing, +48V, its own settings and preferences (`/-prefs`). */
function isSetupWrite(target: MixTarget, param: string): boolean {
  if (target.kind === 'console') {
    if (MUTE_GROUP.test(param)) return false
    if (param.startsWith('/-prefs/')) return true
  }
  return setupOfParam(target, param) !== null
}

/**
 * Checks the parameters a request writes beyond its route's permission: the
 * console's setup (routing, +48V, its own settings) needs `mixing.setup`,
 * the mix's sound only the route's. Null when allowed, else the refusal.
 */
export function refuseSetup(
  params: { target: MixTarget; param: string }[],
  checkPermission: CheckPermission,
): Response | null {
  const setup = params.some(({ target, param }) => isSetupWrite(target, param))
  return setup ? checkPermission('mixing.setup') : null
}
