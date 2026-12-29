import type { ListenWant, PlannedListen } from './types'
import { text } from '../../planText/planText'
import { usbText } from '../../planText/usbText'
import type { RoutingSnapshot } from '../../routing/types'
import { xairAddress } from '../../routing/xairAddresses'
import { xairPatchOf } from '../../routing/xairPatchOf'
import { xairSendOf } from '../../routing/xairSendOf'
import { tapPoint } from '../tapPoint'
import type { TapPoint, UsbSend } from '../types'

/**
 * Each want on an X Air's USB: a send that carries it already, else one nothing else on the computer uses (`kept`),
 * pointed at it for the listen: an unnamed channel's first, the highest number first. A USB send goes to the computer
 * alone, so nobody in the hall hears it change. X Airs send channels, buses and Main L/R; none has matrices.
 */
export function planXairListen(
  snapshot: RoutingSnapshot,
  sends: UsbSend[],
  wants: ListenWant[],
  kept: ReadonlySet<number>,
  names: Record<string, string>,
): PlannedListen {
  const patch = xairPatchOf(snapshot)
  const held = new Set(kept)
  /** The sends this plan points at something else: what they carried is gone for the wants after. */
  const moved = new Set<number>()
  const plan: PlannedListen = { sends: [], changes: [], missing: [] }
  const free = sends
    .filter(
      (send) =>
        snapshot.values[xairAddress.sendSource(send.usb)] !== undefined &&
        snapshot.values[xairAddress.sendTap(send.usb)] !== undefined,
    )
    .reverse()
    .sort((a, b) => Number(isNamed(a, names)) - Number(isNamed(b, names)))

  const carrying = (want: ListenWant, tap: string) =>
    sends.find((send) => {
      if (moved.has(send.usb)) return false
      const carries = xairSendOf(snapshot, send.usb, patch)
      if (tap === 'AIN') {
        return (
          carries.kind === 'socket' &&
          carries.channels.includes(want.channel as number)
        )
      }
      return (
        (carries.kind === 'channel' || carries.kind === 'mix') &&
        carries.src === want.source &&
        tapPoint(String(snapshot.values[xairAddress.sendTap(send.usb)])) ===
          tapPoint(tap)
      )
    })
  const take = (want: ListenWant, usb: number, tap: string) => {
    held.add(usb)
    const point: TapPoint = want.channel === undefined ? 'mix' : tapPoint(tap)
    plan.sends.push({
      usb,
      label: want.label,
      ...(want.channel !== undefined && { channel: want.channel }),
      point,
      tap,
      want,
    })
  }

  for (const want of wants) {
    const [first = 'POST', ...others] = want.taps
    const ready = carrying(want, first)
    if (ready) {
      take(want, ready.usb, first)
      continue
    }
    const usb = free.find((send) => !held.has(send.usb))?.usb
    // A socket is patched to its channel: its number is the patch's, not the channel's.
    const source =
      first === 'AIN' ? patch.get(want.channel as number) : want.source
    if (usb !== undefined && source !== undefined && source <= 37) {
      for (const [address, value] of [
        [xairAddress.sendSource(usb), source],
        [xairAddress.sendTap(usb), first],
      ] as const) {
        const from = snapshot.values[address] as string | number
        if (String(from) === String(value)) continue
        plan.changes.push({
          address,
          value,
          from,
          purpose: text('purpose.monitorCarries', {
            usb: usbText([usb]),
            what: want.label,
          }),
        })
      }
      moved.add(usb)
      take(want, usb, first)
      continue
    }
    const other = [...others, ...(want.orSocket ? ['AIN'] : [])].find((tap) =>
      carrying(want, tap),
    )
    if (other) {
      take(want, carrying(want, other)?.usb as number, other)
      continue
    }
    plan.missing.push(
      `${want.label}: no USB send carries it, and each of the others is in use on this computer (a recording, the virtual mixer, a monitor, Host FX, a mix or a live service's channel), so it can't be brought here now without changing what one of them gets.`,
    )
  }
  return plan
}

const isNamed = (send: UsbSend, names: Record<string, string>) =>
  send.channel !== undefined && !!names[String(send.channel)]
