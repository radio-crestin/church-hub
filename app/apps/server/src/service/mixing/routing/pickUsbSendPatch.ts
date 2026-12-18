import type { XairPatch } from '@church-hub/mixer-osc'

import type { RoutingSnapshot } from './types'
import { xairPatchOf } from './xairPatchOf'

/** The patch the picker ranks by: a channel whose insrc wasn't reported is taken to be on its factory socket. */
export function pickUsbSendPatch(snapshot: RoutingSnapshot): {
  patch: XairPatch
  guessed: number[]
} {
  const patch = new Map(xairPatchOf(snapshot))
  const guessed = [...patch]
    .filter(([, index]) => index === undefined)
    .map(([channel]) => channel)
  for (const channel of guessed) patch.set(channel, channel - 1)
  return { patch, guessed }
}
