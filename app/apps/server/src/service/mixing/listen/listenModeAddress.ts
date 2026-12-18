import type { SoloSwitch } from '@church-hub/mixer-osc'

/** PFL / AFL is two settings: one for channels and returns, one for buses, FX sends, matrices and the mains. */
export function listenModeAddress(sw: SoloSwitch): string | null {
  const { kind } = sw.strip
  if (kind === 'channel' || kind === 'aux' || kind === 'fxreturn') {
    return '/config/solo/chmode'
  }
  if (['bus', 'fxsend', 'matrix', 'main', 'mono'].includes(kind)) {
    return '/config/solo/busmode'
  }
  return null
}
