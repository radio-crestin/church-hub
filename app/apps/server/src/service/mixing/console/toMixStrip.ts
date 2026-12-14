import { type StripDef, stripAddresses } from './consoleLayout'
import type { ConsoleValues } from './readStripValues'
import type { MixStrip } from '../types'

/** A strip from the console's values; what the console never reported reads as empty, muted and at -∞. */
export function toMixStrip(def: StripDef, values: ConsoleValues): MixStrip {
  const at = stripAddresses(def.id)
  return {
    ...def,
    name: String(values.get(at.name) ?? ''),
    color: String(values.get(at.color) ?? 'OFF'),
    on: values.get(at.on) === 'ON',
    level: Number(values.get(at.level) ?? -90),
  }
}
