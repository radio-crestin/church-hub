import { type PlanText, text } from '../../planText/planText'
import { rawText } from '../../planText/rawText'
import { stripText } from '../../planText/stripText'
import { valueText } from '../plan/valueText'
import type { HostFxSlot, RoutingDiffer } from '../types'

/** A strip number from an address's strip: "ch" "05" → 5, "rtn" "aux" → 17, "rtn" "2" → 22 (FX return 2). */
function stripOf(kind: string, n: string): number {
  if (kind === 'ch') return Number(n)
  return n === 'aux' ? 17 : 20 + Number(n)
}

/** A value the slot needs and the console lost, in the person's words. */
export function problemText(
  slot: Pick<HostFxSlot, 'mixerKind' | 'notes'>,
  { address, wanted, now }: RoutingDiffer,
): PlanText {
  const kind = slot.mixerKind
  const said = (value: string | number | null, none: string) =>
    value === null
      ? text(none)
      : (valueText(kind, address, value) ?? rawText(value))
  const rtnsrc = /^\/(ch|rtn)\/(\d\d|\d|aux)\/config\/rtnsrc$/.exec(address)
  if (kind === 'xair' && rtnsrc?.[1] && rtnsrc[2]) {
    return text('problem.playsOther', {
      strip: stripText(kind, stripOf(rtnsrc[1], rtnsrc[2])),
      playing: said(now, 'label.unknownUsbReturn'),
      wanted: said(wanted, 'label.noAnswer'),
    })
  }
  const rtnsw = /^\/(ch|rtn)\/(\d\d|\d|aux)\/preamp\/rtnsw$/.exec(address)
  if (kind === 'xair' && rtnsw?.[1] && rtnsw[2] && wanted === 'ON') {
    const fx =
      rtnsw[1] === 'rtn' && rtnsw[2] !== 'aux' ? Number(rtnsw[2]) : undefined
    if (fx !== undefined) {
      const effect = slot.notes.find(
        (n) => n.key === 'note.fxReturnTaken' && n.params?.n === fx,
      )?.params?.effect
      return text('problem.fxPlaysAgain', {
        n: fx,
        effect: effect ?? text('label.fx', { n: fx }),
        now: said(now, 'label.noAnswer'),
      })
    }
    return text('problem.usbReturnOff', {
      strip: stripText(kind, stripOf(rtnsw[1], rtnsw[2])),
    })
  }
  return text('problem.value', {
    address,
    now: said(now, 'label.noAnswer'),
    wanted: said(wanted, 'label.noAnswer'),
  })
}
