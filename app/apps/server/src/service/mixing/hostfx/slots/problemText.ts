import { xairStripLabel } from '../../routing/xairStripLabel'
import { capitalized } from '../plan/stripNames'
import { valueText } from '../plan/valueText'
import type { HostFxSlot, RoutingDiffer } from '../types'

/** A strip number from an address's strip: "ch" "05" → 5, "rtn" "aux" → 17, "rtn" "2" → 22 (FX return 2). */
function stripOf(kind: string, n: string): number {
  if (kind === 'ch') return Number(n)
  return n === 'aux' ? 17 : 20 + Number(n)
}

/** A value the slot needs and the console lost, in words. */
export function problemText(
  slot: Pick<HostFxSlot, 'mixerKind' | 'notes'>,
  { address, wanted, now }: RoutingDiffer,
): string {
  const kind = slot.mixerKind
  const rtnsrc = /^\/(ch|rtn)\/(\d\d|\d|aux)\/config\/rtnsrc$/.exec(address)
  if (kind === 'xair' && rtnsrc?.[1] && rtnsrc[2]) {
    const strip = capitalized(xairStripLabel(stripOf(rtnsrc[1], rtnsrc[2])))
    const playing =
      now === null
        ? 'an unknown USB return'
        : (valueText(kind, address, now) ?? String(now))
    return `${strip} plays ${playing}, the slot writes ${valueText(kind, address, wanted) ?? wanted}.`
  }
  const rtnsw = /^\/(ch|rtn)\/(\d\d|\d|aux)\/preamp\/rtnsw$/.exec(address)
  if (kind === 'xair' && rtnsw?.[1] && rtnsw[2] && wanted === 'ON') {
    const fx =
      rtnsw[1] === 'rtn' && rtnsw[2] !== 'aux' ? Number(rtnsw[2]) : undefined
    if (fx !== undefined) {
      const effect =
        slot.notes
          .find((n) => n.startsWith(`FX return ${fx} stops playing`))
          ?.match(/the console's (FX \d(?: \([^)]+\))?)/)?.[1] ?? `FX ${fx}`
      return `FX return ${fx} plays the console's ${effect} again: rtnsw is ${now ?? 'not answering'}.`
    }
    const strip = capitalized(xairStripLabel(stripOf(rtnsw[1], rtnsw[2])))
    return `${strip} no longer plays its USB return (the effect).`
  }
  const text = (value: string | number | null) =>
    value === null
      ? 'nothing (no answer)'
      : (valueText(kind, address, value) ?? String(value))
  return `${address} is ${text(now)}, the slot needs ${text(wanted)}.`
}
