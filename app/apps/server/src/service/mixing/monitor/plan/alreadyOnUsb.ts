import { x32Carrying } from './x32Carrying'
import { xairCarrying } from './xairCarrying'
import type { RoutingSnapshot } from '../../routing/types'
import type { MixSource } from '../types'

/** The USB channels already carrying every source of the mix, and what keeps them there; null when one isn't. */
export function alreadyOnUsb(
  snapshot: RoutingSnapshot,
  sources: MixSource[],
): { usbChannels: number[]; requires: Record<string, string | number> } | null {
  const usbChannels: number[] = []
  const requires: Record<string, string | number> = {}
  for (const { source } of sources) {
    const hit =
      snapshot.kind === 'xair'
        ? xairCarrying(snapshot, source)
        : x32Carrying(snapshot, source)
    if (!hit) return null
    usbChannels.push(hit.usb)
    Object.assign(requires, hit.requires)
  }
  return { usbChannels, requires }
}
