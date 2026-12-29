import type { ListenWant, PlannedListen } from './types'
import { wingTakes } from './wingTakes'
import { text } from '../../planText/planText'
import { usbText } from '../../planText/usbText'
import type { RoutingSnapshot } from '../../routing/types'
import { wingAddress } from '../../routing/wing/wingRoutingAddresses'
import { sameWingSource, wingSourceAt } from '../../routing/wing/wingSource'
import {
  WING_USER_SIGNALS,
  type WingStripTap,
  wingStripTapAt,
  wingUserAddress,
} from '../../routing/wing/wingUserSignals'
import type { UsbSend } from '../types'

/**
 * Each want on a WING's USB: a send that carries it already, else one nothing else on the computer uses (`kept`),
 * the highest number first. A mix is a source of its own; a channel before or after its fader goes through a user
 * signal, one that isn't set to anything. A USB send goes to the computer alone, so nobody in the hall hears it change.
 */
export function planWingListen(
  { values }: RoutingSnapshot,
  sends: UsbSend[],
  wants: ListenWant[],
  kept: ReadonlySet<number>,
): PlannedListen {
  const now = { ...values }
  const held = new Set(kept)
  const plan: PlannedListen = { sends: [], changes: [], missing: [] }
  const signals = Array.from({ length: WING_USER_SIGNALS }, (_, i) => i + 1)
  const free = sends.filter(({ usb }) => !held.has(usb)).reverse()

  for (const want of wants) {
    const takes = wingTakes(now, want)
    const taken = (take: (typeof takes)[number], usb: number) => {
      held.add(usb)
      plan.sends.push({
        usb,
        label: want.label,
        ...(want.channel !== undefined && { channel: want.channel }),
        point: take.point,
        want,
      })
    }
    /** A strip's sound comes by the user signal set to it. */
    const sourceOf = (take: (typeof takes)[number]) => {
      if ('source' in take) return take.source
      const n = signals.find((s) => sameTap(wingStripTapAt(now, s), take.strip))
      return n === undefined ? null : { group: 'USR', input: n }
    }
    const carrying = (take: (typeof takes)[number]) => {
      const source = sourceOf(take)
      return source
        ? sends.find(({ usb }) => {
            const at = wingSourceAt(now, wingAddress.send(usb))
            return at !== null && sameWingSource(at, source)
          })
        : undefined
    }
    const ready = takes.find(carrying)
    if (ready) {
      taken(ready, (carrying(ready) as UsbSend).usb)
      continue
    }
    const [first] = takes
    const send = free.find(({ usb }) => !held.has(usb))
    const signal =
      first && 'strip' in first && !sourceOf(first)
        ? signals.find((n) => now[wingUserAddress(n).grp] === 'OFF')
        : undefined
    const needsSignal = first && 'strip' in first && !sourceOf(first)
    if (!first || !send || (needsSignal && signal === undefined)) {
      if (!first) {
        plan.missing.push(
          `${want.label}: nothing feeds it on the WING now, so there is nothing to hear.`,
        )
        continue
      }
      plan.missing.push(
        `${want.label}: no USB send carries it, and ${
          send
            ? `each of the WING's ${WING_USER_SIGNALS} user signals is in use`
            : 'each of the others is in use on this computer (a recording, the virtual mixer, a monitor, a mix or a live service’s channel)'
        }, so it can't be brought here now without changing what one of them gets.`,
      )
      continue
    }
    const purpose = text('purpose.monitorCarries', {
      usb: usbText([send.usb]),
      what: want.label,
    })
    const set = (address: string, value: string | number) => {
      const from = now[address]
      if (from === undefined || String(from) === String(value)) return
      plan.changes.push({ address, value, from, purpose })
      now[address] = value
    }
    if ('strip' in first && signal !== undefined) {
      const user = wingUserAddress(signal)
      set(user.in, first.strip.number)
      set(user.tap, first.strip.tap)
      set(user.lr, 'L+R')
      set(user.grp, first.strip.kind)
    }
    const source = sourceOf(first)
    if (source) {
      const { group, input } = wingAddress.send(send.usb)
      set(group, source.group)
      set(input, source.input)
    }
    taken(first, send.usb)
  }
  return plan
}

const sameTap = (a: WingStripTap | null, b: WingStripTap) =>
  a !== null && a.kind === b.kind && a.number === b.number && a.tap === b.tap
