import type { SoloSwitch } from '@church-hub/mixer-osc'

import { mixerFamily } from '../family/mixerFamily'
import type { ConsoleKind } from '../types'

/**
 * Where PFL / AFL is set for a strip: one setting for channels and returns, one for buses, FX sends, matrices and
 * the mains; a WING has one more for its matrices and one for its mains. Null for a DCA.
 */
export function listenModeAddress(
  sw: SoloSwitch,
  console: ConsoleKind,
): string | null {
  const { kind } = sw.strip
  if (kind === 'channel' || kind === 'aux' || kind === 'fxreturn') {
    return '/config/solo/chmode'
  }
  if (mixerFamily(console) === 'wing') {
    if (kind === 'matrix') return '/config/solo/mtxmode'
    if (kind === 'main' || kind === 'extramain') return '/config/solo/mainmode'
  }
  if (['bus', 'fxsend', 'matrix', 'main', 'mono'].includes(kind)) {
    return '/config/solo/busmode'
  }
  return null
}
