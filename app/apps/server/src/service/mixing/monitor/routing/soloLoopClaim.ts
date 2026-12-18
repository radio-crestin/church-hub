import { pad2 } from '@church-hub/mixer-osc'

import type { SlotClaim } from '../../hostfx/types'
import { text } from '../../planText/planText'
import { blockOf } from '../../routing/blockOf'
import type { RoutingSnapshot } from '../../routing/types'
import { activeSoloLoop } from '../../soloLoop/activeSoloLoop'
import { soloLoopUsbSends } from '../../soloLoop/soloLoopUsbSends'

/**
 * The console's solo loop as a claim on the USB sends Listen hears it on
 * (on an X32 their card blocks), so a monitor plans around it like around a
 * Host FX slot; null without a loop or while nothing carries it.
 */
export function soloLoopClaim(snapshot: RoutingSnapshot): SlotClaim | null {
  const sends = soloLoopUsbSends(snapshot, activeSoloLoop())
  if (sends.length === 0) return null
  const addresses = sends.map((usb) =>
    snapshot.kind === 'x32'
      ? `/config/routing/CARD/${blockOf(usb)}`
      : `/routing/usb/${pad2(usb)}/src`,
  )
  const requires = Object.fromEntries(
    addresses.flatMap((address) => {
      const value = snapshot.values[address]
      return value === undefined ? [] : [[address, value]]
    }),
  )
  return {
    slotId: 'solo-loop',
    name: 'the solo loop',
    holder: text('label.soloLoop'),
    requires,
    engine: { inputs: sends, outputs: [], passthrough: [] },
  }
}
