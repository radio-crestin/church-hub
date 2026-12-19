import { getMixingStatus } from './consoleConnection'
import { MixingInputError } from './mixingErrors'
import { mixScope } from './mixScope'
import { mixParamAddress } from './mixValueAddress'
import { sceneFamily } from '../scenes/sceneFamily'
import type { SceneSetup } from '../scenes/types'
import type { ConsoleKind, MixParam, MixTarget } from '../types'

const KINDS: ConsoleKind[] = ['x32', 'xair']

/**
 * The setup a parameter is (routing, +48V, the console's own settings) by
 * the one rule (mixScope), or null for the mix's sound or a parameter no
 * console has: on the connected console, else on the first kind that has
 * it, so a mix saved with no console connected is judged too.
 */
export function setupOfParam(
  target: MixTarget,
  param: MixParam,
): SceneSetup | null {
  const connected = getMixingStatus().console?.kind
  for (const kind of connected ? [connected] : KINDS) {
    try {
      const scope = mixScope(
        mixParamAddress(kind, target, param),
        sceneFamily(kind),
      )
      return scope === 'sound' ? null : scope
    } catch (error) {
      if (!(error instanceof MixingInputError)) throw error
    }
  }
  return null
}
