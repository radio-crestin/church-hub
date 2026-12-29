import { type StripDef, stripAddresses } from './consoleLayout'
import type { ConsoleValues } from './readStripValues'
import type { MixStrip } from '../types'

/** The groups a strip's `grp/dca` or `grp/mute` bitmap names, 1-based. */
function groupsOf(bitmap: string | number | undefined): number[] {
  const bits = Number(bitmap ?? 0)
  const groups: number[] = []
  for (let bit = 0; bit < 16; bit++) {
    if (bits & (1 << bit)) groups.push(bit + 1)
  }
  return groups
}

/** A strip from the console's values; what the console never reported reads as empty, muted and at -∞. */
export function toMixStrip(def: StripDef, values: ConsoleValues): MixStrip {
  const at = stripAddresses(def) as Record<string, string>
  const pan = at.pan === undefined ? undefined : values.get(at.pan)
  return {
    ...def,
    name: String(values.get(at.name as string) ?? ''),
    color: String(values.get(at.color as string) ?? 'OFF'),
    on: values.get(at.on as string) === 'ON',
    level: Number(values.get(at.level as string) ?? -90),
    pan: pan === undefined ? null : Number(pan),
    dcas: at.dcas === undefined ? [] : groupsOf(values.get(at.dcas)),
    muteGroups:
      at.muteGroups === undefined ? [] : groupsOf(values.get(at.muteGroups)),
  }
}
