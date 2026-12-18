import { type PlanText, text } from '../../planText/planText'
import { stripText } from '../../planText/stripText'
import { compactList } from '../../routing/compactList'
import { xairReturnStrip } from '../plan/xairReturnStrip'
import type { HostFxSlot } from '../types'

/** Where a slot's effect comes back, with the USB channels the engine writes: "FX return 2, USB 13-14", "Ch 31-32, USB 31-32". */
export function returnTarget(
  slot: Pick<HostFxSlot, 'mixerKind' | 'request' | 'engine'>,
): PlanText {
  const withUsb = (what: PlanText) =>
    slot.engine.outputs.length
      ? text('label.withUsb', {
          what,
          usb: text('label.usb', { list: compactList(slot.engine.outputs) }),
        })
      : what
  if (slot.mixerKind === 'x32') {
    const channels =
      slot.request.kind === 'insert' && slot.request.channel !== undefined
        ? [slot.request.channel]
        : slot.engine.outputs
    return withUsb(text('label.ch', { n: compactList(channels) }))
  }
  const strip = xairReturnStrip(slot)
  const stereo =
    slot.request.kind === 'send' &&
    typeof slot.request.returnTo === 'number' &&
    slot.request.stereo
  return withUsb(
    stereo
      ? text('label.ch', { n: `${strip}-${strip + 1}` })
      : stripText('xair', strip),
  )
}
