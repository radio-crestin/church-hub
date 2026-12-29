import { getMixingStatus } from './consoleConnection'
import { MixingInputError } from './mixingErrors'
import { mixScope } from './mixScope'
import { mixParamAddress } from './mixValueAddress'
import { mixerFamily } from '../family/mixerFamily'
import type { SceneSetup } from '../scenes/types'
import type { ConsoleKind, MixParam, MixTarget } from '../types'

const KINDS: ConsoleKind[] = ['x32', 'xair', 'wing']

/** A mute group (`/config/mute/N`) is pressed while mixing, like a mute, though the console keeps it among its settings. */
const MUTE_GROUP = /^\/config\/mute\/\d$/

/** The setup an address is for who may write it: mixScope's, with the console's preferences (`/-prefs`) its own settings and a mute group the mix. */
function setupOfAddress(address: string, kind: ConsoleKind): SceneSetup | null {
  if (MUTE_GROUP.test(address)) return null
  if (address.startsWith('/-prefs/')) return 'console'
  const scope = mixScope(address, mixerFamily(kind))
  return scope === 'sound' ? null : scope
}

/**
 * The setup a parameter is (routing, +48V, the console's own settings and
 * preferences), which only `mixing.setup` may write, by the one rule
 * (mixScope), or null for the mix's sound, a mute group or a parameter no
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
      return setupOfAddress(mixParamAddress(kind, target, param), kind)
    } catch (error) {
      if (!(error instanceof MixingInputError)) throw error
    }
  }
  return null
}
