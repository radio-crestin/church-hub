import { compactList } from '../../routing/compactList'
import { xairStripLabel } from '../../routing/xairStripLabel'
import { capitalized } from '../plan/stripNames'
import { xairReturnStrip } from '../plan/xairReturnStrip'
import type { HostFxSlot } from '../types'

/** Where a slot's effect comes back, with the USB channels the engine writes: "FX return 2, USB 13-14", "Ch 31-32, USB 31-32". */
export function returnTarget(
  slot: Pick<HostFxSlot, 'mixerKind' | 'request' | 'engine'>,
): string {
  const usb = slot.engine.outputs.length
    ? `, USB ${compactList(slot.engine.outputs)}`
    : ''
  if (slot.mixerKind === 'x32') {
    const channels =
      slot.request.kind === 'insert' && slot.request.channel !== undefined
        ? [slot.request.channel]
        : slot.engine.outputs
    return `Ch ${compactList(channels)}${usb}`
  }
  const strip = xairReturnStrip(slot)
  const stereo =
    slot.request.kind === 'send' &&
    typeof slot.request.returnTo === 'number' &&
    slot.request.stereo
      ? `-${strip + 1}`
      : ''
  return `${capitalized(xairStripLabel(strip))}${stereo}${usb}`
}
