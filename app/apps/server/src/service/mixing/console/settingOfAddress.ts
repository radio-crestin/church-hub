import { stripDefs } from './consoleLayout'
import { type MixParam, mixParamOfAddress } from './mixParamOfAddress'
import type { ConsoleKind, MixSettingPath, MixTarget } from '../types'

function stripTarget(kind: ConsoleKind, address: string) {
  for (const strip of stripDefs(kind)) {
    const prefix = `/${strip.id}/`
    if (!address.startsWith(prefix)) continue
    const target: MixTarget =
      strip.kind === 'main'
        ? { kind: 'main' }
        : { kind: strip.kind, number: strip.number }
    return { target, path: address.slice(prefix.length) }
  }
  return null
}

/**
 * The mix parameter any address of the console holds: a mute or a level
 * (mixParamOfAddress), a setting under a channel, bus or the main mix
 * (`/ch/01/eq/1/g` is channel 1's `eq/1/g`), else a setting of the whole
 * console (`/dca/1/fader` is the console's `dca/1/fader`).
 */
export function settingOfAddress(kind: ConsoleKind, address: string): MixParam {
  const mix = mixParamOfAddress(address)
  if (mix) return mix
  const strip = stripTarget(kind, address)
  if (strip)
    return { target: strip.target, param: strip.path as MixSettingPath }
  return {
    target: { kind: 'console' },
    param: address.slice(1) as MixSettingPath,
  }
}

/** The address is under a strip of either console kind: a setting of that strip, not of the console. */
export function isStripAddress(address: string): boolean {
  return (['x32', 'xair'] as ConsoleKind[]).some(
    (kind) => stripTarget(kind, address) !== null,
  )
}
